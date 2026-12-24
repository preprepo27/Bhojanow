package com.bhojanow.order;

/**
 * Works out the delivery distance, fee and travel time. Roads are longer than a straight line, so the
 * straight distance is multiplied by 1.3. A routing service would give exact roads.
 */
final class Distance {
  record Point(double lat, double lng) {}

  static final double MAX_KM = 10;
  private static final long BASE_FEE_PAISE = 3_000;
  private static final double BASE_KM = 3;
  private static final long EXTRA_KM_PAISE = 800;
  private static final double EARTH_KM = 6371;
  private static final double ROAD_FACTOR = 1.3;

  private Distance() {}

  static double roadKm(Point a, Point b) {
    double lat = Math.toRadians(b.lat() - a.lat());
    double lng = Math.toRadians(b.lng() - a.lng());
    double h = Math.pow(Math.sin(lat / 2), 2)
        + Math.cos(Math.toRadians(a.lat())) * Math.cos(Math.toRadians(b.lat())) * Math.pow(Math.sin(lng / 2), 2);
    return 2 * EARTH_KM * Math.asin(Math.sqrt(h)) * ROAD_FACTOR;
  }

  /** Rs 30 for the first 3 km, then Rs 8 for each further kilometre started. */
  static long feePaise(double km) {
    return BASE_FEE_PAISE + (long) Math.ceil(Math.max(0, km - BASE_KM)) * EXTRA_KM_PAISE;
  }

  /** City traffic at about 20 km an hour, plus 5 minutes to park and hand over. */
  static int travelMinutes(double km) {
    return 5 + (int) Math.ceil(km * 3);
  }
}
