package com.bhojanow.restaurant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

class PhotoCleanerTest {

  @Test
  void largePhotosAreMadeSmaller() throws IOException {
    var png = new ByteArrayOutputStream();
    ImageIO.write(new BufferedImage(3000, 1500, BufferedImage.TYPE_INT_ARGB), "png", png);
    var result = ImageIO.read(new ByteArrayInputStream(PhotoCleaner.clean(png.toByteArray())));
    assertEquals(960, result.getWidth());
    assertEquals(480, result.getHeight());
  }

  @Test
  void otherFilesAreRefused() {
    assertThrows(IllegalArgumentException.class, () -> PhotoCleaner.clean("<script>".getBytes()));
    assertThrows(IllegalArgumentException.class, () -> PhotoCleaner.clean(new byte[0]));
  }
}
