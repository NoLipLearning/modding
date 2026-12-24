const W = -Math.PI / 2;
const E = Math.PI / 2;
const N = Math.PI;
/** model, x, z, which way it faces, height off the ground. */
export const PLACED: [string, number, number, number, number?][] = [
  // Quik Fuel
  ['air_machine', 23.4, -14, W],
  ['ice_freezer', 25.4, -28.4, W],
  ['propane_cage', 25.4, -26.3, W],
  ['security_pillars', 24.9, -21.2, W],
  ['pony_ride', 25.1, -18.6, W],
  ['car_wash', 36.6, -14.6, 0],
  ['dumpster2', 38.4, -28.5, W],
  ['fuel_pump', 11.6, -24, 0],
  ['speed_bump', 10.4, -13.6, 0],
  ['cart_corral', -13.4, -12.2, E],
  // Millbrook Park
  ['swing_set', -46.6, 29.2, 2.6],
  ['slide', -42.2, 27.6, 0.6],
  ['spring_rider', -41, 31.2, 0.9],
  ['bbq_park', -36.4, 25, 0.4],
  ['water_fountain', -31.3, 24.2, W],
  ['duck_sign', -33.2, 17.6, 0.3],
  ['park_bin', -31.4, 26.2, 0],
  ['statue', -36, 33.4, 0.2],
  ['lawn_chairs', -40.6, 21.4, N],
  // Sunset Trailer Court
  ['couch', -64.9, -61.6, W],
  ['crt_tv', -66.7, -61.6, E],
  ['recliner', -65.1, -63.4, -1.9],
  ['mattress', -65, -65.4, 0.3],
  ['washer', -66.6, -57, E],
  ['laundry_pile', -65.3, -56.6, 0.4],
  ['treadmill', -64.6, -67.6, 2.2],
  ['satellite_dish', -66.2, -71.2, 0.7],
  ['flamingos', -63.6, -55.4, 0.5],
  ['motorbike', -65.6, -52.4, 0.3],
  // The harbor walk
  ['life_ring', 96.4, -4.6, W],
  ['dinghy', 94.6, -8.6, 1.3],
  ['bait_cooler', 95.9, -6.2, W],
  ['bollard', 96.2, 3.6, 0],
  ['sunk_boat', 103, -9.5, 0.7, -1.3],
  ['ice_cream_truck', 93.4, 7.6, E],
  ['menu_board', 92, 11.4, W],
  // First Church of the Deductible
  ['tombstone_a', 63, 101, N],
  ['tombstone_b', 65.6, 101, N],
  ['tombstone_c', 68, 101.2, N],
  ['tombstone_d', 70.4, 101, N],
  ['mausoleum', 74, 103.4, W],
  ['fence_gate', 60.4, 101.6, E],
  // A yard sale on Cedar
  ['bed', 41.6, 71.6, 0.2],
  ['bookshelf', 39.6, 72.6, N],
  ['crib', 37.8, 72.4, N],
  ['kitchen_table', 38.4, 69.8, 1.5],
  ['microwave', 38.4, 69.8, N, 0.86],
  ['coffee_table', 35.4, 69, 0.2],
  ['fish_tank', 35.6, 72.2, N],
  ['floor_lamp', 34.2, 71.4, 0],
  ['toilet', 33, 69.2, N],
  ['bathtub', 32.2, 71.3, 0.4],
  ['wheelbarrow', 43.8, 69.4, 0.6],
  ['kiddie_pool', 29.4, 70.4, 0],
  ['grill', 28.4, 72.4, N],
  // The impound yard, the works yard, the odd corners
  ['school_bus', -29.6, -89.4, 0],
  ['tow_truck', -16.4, -89.4, 0.2],
  ['garbage_truck', -38.2, -21, E],
  ['food_truck', 41, -116.6, N],
  ['golf_cart', 76.2, 30, 0.3],
  ['transformer_box', 66.4, -89, 0],
  ['warning_sign', 65, -86.3, 0],
  ['power_pole', 62.4, -98.6, 0],
];
/** The rest live indoors: the bar, the donut shop and the new station. */
export const INDOORS = ['bar_stool', 'pool_table', 'jukebox', 'dartboard', 'neon_sign', 'keg', 'booth', 'donut_case', 'donut_tower', 'coffee_urn', 'register_counter', 'evidence_bag', 'evidence_markers', 'breathalyzer', 'body_bag', 'road_flare', 'spike_strip2', 'clipboard', 'tape_stand', 'roof_coffee', 'gaming_chair'];
