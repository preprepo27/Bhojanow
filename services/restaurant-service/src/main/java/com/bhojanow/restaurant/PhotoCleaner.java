package com.bhojanow.restaurant;

import java.awt.Color;
import java.awt.Image;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;

/**
 * Redraws every upload as a new JPEG. That proves the file is a picture, removes hidden data such as
 * the place it was taken, and keeps the size small.
 */
final class PhotoCleaner {
  static final int MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
  private static final int MAX_SIDE = 960;
  private static final long MAX_PIXELS = 40_000_000;

  private PhotoCleaner() {}

  /** Throws IllegalArgumentException with a sentence for the user if the file can't be used. */
  static byte[] clean(byte[] upload) {
    if (upload.length > MAX_UPLOAD_BYTES) {
      throw new IllegalArgumentException("Choose a photo smaller than 8 MB.");
    }
    try {
      return write(fit(read(upload)));
    } catch (IOException | RuntimeException e) {
      if (e instanceof IllegalArgumentException known && known.getMessage() != null && known.getMessage().startsWith("Choose")) {
        throw known;
      }
      throw new IllegalArgumentException("Choose a JPEG or PNG photo. This file couldn't be read.", e);
    }
  }

  private static BufferedImage read(byte[] upload) throws IOException {
    try (var input = ImageIO.createImageInputStream(new ByteArrayInputStream(upload))) {
      var readers = ImageIO.getImageReaders(input);
      if (!readers.hasNext()) {
        throw new IOException("Not a picture");
      }
      ImageReader reader = readers.next();
      try {
        reader.setInput(input);
        int width = reader.getWidth(0);
        int height = reader.getHeight(0);
        // Checked before decoding: a tiny file can claim to be enormous and use up all memory.
        if ((long) width * height > MAX_PIXELS) {
          throw new IllegalArgumentException("Choose a photo with fewer than 40 megapixels.");
        }
        var param = reader.getDefaultReadParam();
        int step = Math.max(1, Math.max(width, height) / (MAX_SIDE * 2));
        param.setSourceSubsampling(step, step, 0, 0);
        return reader.read(0, param);
      } finally {
        reader.dispose();
      }
    }
  }

  private static BufferedImage fit(BufferedImage source) {
    double scale = Math.min(1, (double) MAX_SIDE / Math.max(source.getWidth(), source.getHeight()));
    int width = Math.max(1, (int) Math.round(source.getWidth() * scale));
    int height = Math.max(1, (int) Math.round(source.getHeight() * scale));
    var result = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
    var g = result.createGraphics();
    g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
    g.drawImage((Image) source, 0, 0, width, height, Color.WHITE, null); // white behind transparent PNGs
    g.dispose();
    return result;
  }

  private static byte[] write(BufferedImage image) throws IOException {
    var bytes = new ByteArrayOutputStream();
    ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
    try (var output = ImageIO.createImageOutputStream(bytes)) {
      writer.setOutput(output);
      var param = writer.getDefaultWriteParam();
      param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
      param.setCompressionQuality(0.82f);
      writer.write(null, new IIOImage(image, null, null), param);
    } finally {
      writer.dispose();
    }
    return bytes.toByteArray();
  }
}
