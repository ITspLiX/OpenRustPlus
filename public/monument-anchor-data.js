// Original Rust scene Transform landmarks; see scripts/build-original-anchor-data.mjs and update-*-anchors.mjs.
export const ORIGINAL_MONUMENT_DATA = [
  {
    "prefabId": 4273840478,
    "tokenPrefixes": [
      "trainyard"
    ],
    "points": [
      {
        "text": "WATER TOWER",
        "localX": -41.375,
        "localZ": -38.75,
        "sourceObject": "water_tower_industrial",
        "sourceObjectId": 8143,
        "sourceRole": "Original water tower",
        "key": "water_tower_industrial:-41.375:-38.750"
      },
      {
        "text": "TRAIN CAR UNLOADER",
        "localX": -8,
        "localZ": 42.755001068115234,
        "sourceObject": "coaling_tower",
        "sourceObjectId": 6685,
        "sourceRole": "Original coal/unloading structure; guide location 2",
        "key": "coaling_tower:-8.000:42.755"
      },
      {
        "text": "SWITCH TOWER",
        "localX": 109.39701080322266,
        "localZ": -46.82501220703125,
        "sourceObject": "power_generator_a",
        "sourceObjectId": 8912,
        "sourceRole": "Rooftop generator on the puzzle tower; guide location 8",
        "key": "power_generator_a:109.397:-46.825"
      },
      {
        "text": "GENERATOR ROOM / PUZZLE 1",
        "localX": -31.030000686645508,
        "localZ": 12.899993896484375,
        "sourceObject": "PuzzleRoom1_1",
        "sourceObjectId": 2755,
        "sourceRole": "First puzzle room in the small generator building; guide location 3",
        "key": "PuzzleRoom1_1:-31.030:12.900"
      },
      {
        "text": "PUZZLE ROOM 2",
        "localX": 45.66600036621094,
        "localZ": 7.07598876953125,
        "sourceObject": "PuzzleRoom2",
        "sourceObjectId": 12390,
        "sourceRole": "Original second puzzle-room object",
        "key": "PuzzleRoom2:45.666:7.076"
      },
      {
        "text": "TRAIN TUNNEL",
        "localX": -70.55000305175781,
        "localZ": 6.340000152587891,
        "sourceObject": "corridor_train_tunnel_entrance_b",
        "sourceObjectId": 3808,
        "sourceRole": "Original underground train entrance; guide location 1",
        "key": "corridor_train_tunnel_entrance_b:-70.550:6.340"
      },
      {
        "text": "MAIN BUILDING",
        "localX": 47.55000305175781,
        "localZ": 26.43701171875,
        "sourceObject": "industrial_bld_h",
        "sourceObjectId": 3658,
        "sourceRole": "Main industrial building; do not infer current card loot from the old guide",
        "key": "industrial_bld_h:47.550:26.437"
      },
      {
        "text": "REFINERY ROOM",
        "localX": -51.625,
        "localZ": -53.375,
        "sourceObject": "industrial_bld_f",
        "sourceObjectId": 8150,
        "sourceRole": "Building next to the water tower identified as guide location 6",
        "key": "industrial_bld_f:-51.625:-53.375"
      },
      {
        "text": "BIG YELLOW · CLOSE",
        "localX": -1.75,
        "localZ": 0,
        "sourceObject": "train_crane_a",
        "sourceObjectId": 8946,
        "sourceRole": "Front yellow gantry nearest the southern approach; guide location 10",
        "key": "train_crane_a:-1.750:0.000"
      },
      {
        "text": "BIG YELLOW · FAR",
        "localX": 25.686004638671875,
        "localZ": -32.7750244140625,
        "sourceObject": "train_crane_a",
        "sourceObjectId": 9548,
        "sourceRole": "Second yellow gantry beside the water-tower side; guide location 11",
        "key": "train_crane_a:25.686:-32.775"
      },
      {
        "text": "REAR YELLOW CRANE",
        "localX": 89.63999938964844,
        "localZ": 58.3900146484375,
        "sourceObject": "train_crane_a",
        "sourceObjectId": 8237,
        "sourceRole": "Third physical gantry behind the main building",
        "key": "train_crane_a:89.640:58.390"
      }
    ],
    "sourceRoot": "trainyard_1.prefab",
    "sourceScene": 6
  },
  {
    "prefabId": 158704173,
    "tokenPrefixes": [
      "powerplant"
    ],
    "points": [
      {
        "text": "FULL REACTOR",
        "localX": 38.25,
        "localZ": -3,
        "sourceObject": "cooling_tower_exterior_intact",
        "key": "cooling_tower_exterior_intact:38.250:-3.000"
      },
      {
        "text": "CRUMBLED REACTOR",
        "localX": 38.25,
        "localZ": -73,
        "sourceObject": "cooling_tower_exterior_collapsed",
        "key": "cooling_tower_exterior_collapsed:38.250:-73.000"
      },
      {
        "text": "KEYCARD SPAWN",
        "localX": -31.24,
        "localZ": 13.029,
        "sourceObject": "card_spawner_red"
      },
      {
        "text": "RECYCLER",
        "localX": -20.400002,
        "localZ": 12.167001,
        "sourceObject": "red_recycler_signal_lights"
      },
      {
        "text": "TRAIN TUNNEL",
        "localX": -40.209999084472656,
        "localZ": -76.37000274658203,
        "sourceObject": "corridor_train_tunnel_entrance_b",
        "sourceObjectId": 11917,
        "key": "corridor_train_tunnel_entrance_b:-40.210:-76.370"
      },
      {
        "text": "GENERATOR",
        "localX": 52.050994873046875,
        "localZ": 75.30400085449219,
        "sourceObject": "power_generator_a",
        "sourceObjectId": 5356,
        "key": "power_generator_a:52.051:75.304"
      },
      {
        "text": "GENERATOR",
        "localX": -80.77799987792969,
        "localZ": -75.81300354003906,
        "sourceObject": "power_generator_a",
        "sourceObjectId": 10527,
        "key": "power_generator_a:-80.778:-75.813"
      }
    ],
    "sourceRoot": "powerplant_1.prefab",
    "sourceScene": 5
  },
  {
    "prefabId": 3422899798,
    "tokenPrefixes": [
      "watertreatment"
    ],
    "points": [
      {
        "text": "WATER TOWER",
        "localX": -4.375,
        "localZ": 74.25,
        "sourceObject": "water_tower_industrial",
        "key": "water_tower_industrial:-4.375:74.250"
      },
      {
        "text": "RED CARD SPAWN",
        "localX": 67.331,
        "localZ": 20.268,
        "sourceObject": "card_spawner_red"
      },
      {
        "text": "RECYCLER",
        "localX": 23.848,
        "localZ": -18.038,
        "sourceObject": "red_recycler_signal_lights"
      },
      {
        "text": "TRAIN TUNNEL",
        "localX": -6.5,
        "localZ": -138.5,
        "sourceObject": "corridor_train_tunnel_entrance_b",
        "sourceObjectId": 3439,
        "key": "corridor_train_tunnel_entrance_b:-6.500:-138.500"
      },
      {
        "text": "GENERATOR",
        "localX": 67.16000366210938,
        "localZ": -133.96002197265625,
        "sourceObject": "power_generator_c",
        "sourceObjectId": 7457,
        "key": "power_generator_c:67.160:-133.960"
      },
      {
        "text": "BROKEN TANK",
        "localX": -51.775001525878906,
        "localZ": -63.77496337890625,
        "sourceObject": "industrial_sewage_tank_broken",
        "sourceObjectId": 4625,
        "key": "industrial_sewage_tank_broken:-51.775:-63.775"
      },
      {
        "text": "SEWAGE TANK",
        "localX": -51.875,
        "localZ": -98.074951171875,
        "sourceObject": "industrial_sewage_tank",
        "sourceObjectId": 4680,
        "key": "industrial_sewage_tank:-51.875:-98.075"
      },
      {
        "text": "BROKEN TANK",
        "localX": -6,
        "localZ": -96.7249755859375,
        "sourceObject": "industrial_sewage_tank_broken",
        "sourceObjectId": 7536,
        "key": "industrial_sewage_tank_broken:-6.000:-96.725"
      },
      {
        "text": "SEWAGE TANK",
        "localX": 25.05500030517578,
        "localZ": 16.625,
        "sourceObject": "industrial_sewage_tank",
        "sourceObjectId": 7544,
        "key": "industrial_sewage_tank:25.055:16.625"
      },
      {
        "text": "SEWAGE TANK",
        "localX": 41.025001525878906,
        "localZ": -39.2750244140625,
        "sourceObject": "industrial_sewage_tank",
        "sourceObjectId": 9546,
        "key": "industrial_sewage_tank:41.025:-39.275"
      },
      {
        "text": "BROKEN TANK",
        "localX": -11.974998474121094,
        "localZ": 14.32501220703125,
        "sourceObject": "industrial_sewage_tank_broken",
        "sourceObjectId": 14772,
        "key": "industrial_sewage_tank_broken:-11.975:14.325"
      },
      {
        "text": "SEWAGE TANK",
        "localX": 39.42500305175781,
        "localZ": -96.57501220703125,
        "sourceObject": "industrial_sewage_tank",
        "sourceObjectId": 14823,
        "key": "industrial_sewage_tank:39.425:-96.575"
      }
    ],
    "sourceRoot": "water_treatment_plant_1.prefab",
    "sourceScene": 7
  },
  {
    "prefabId": 2958463062,
    "tokenPrefixes": [
      "harbor2"
    ],
    "sourceRoot": "harbor_2.prefab",
    "sourceScene": 2,
    "points": [
      {
        "text": "CRANE",
        "localX": 119.95,
        "localZ": -10.38,
        "sourceObject": "crane_tower"
      },
      {
        "text": "CRANE",
        "localX": -0.15000153,
        "localZ": 105.18,
        "sourceObject": "crane_tower"
      },
      {
        "text": "CRANE",
        "localX": 120.36,
        "localZ": -78.99,
        "sourceObject": "crane_tower"
      },
      {
        "text": "TRAIN TUNNEL",
        "localX": -46.575005,
        "localZ": -2.0100024,
        "sourceObject": "corridor_train_tunnel_entrance_a (1)"
      }
    ]
  },
  {
    "prefabId": 3348191966,
    "tokenPrefixes": [
      "harbor"
    ],
    "sourceRoot": "harbor_1.prefab",
    "sourceScene": 4,
    "points": [
      {
        "text": "TRAIN TUNNEL",
        "localX": 87.369995,
        "localZ": -47.765,
        "sourceObject": "corridor_train_tunnel_entrance_b"
      }
    ]
  },
  {
    "prefabId": 72186600,
    "tokenPrefixes": [
      "militarytunnel"
    ],
    "sourceRoot": "military_tunnel_1.prefab",
    "sourceScene": 11,
    "points": [
      {
        "text": "TRAIN TUNNEL",
        "localX": -75.64,
        "localZ": 50.42,
        "sourceObject": "corridor_train_tunnel_entrance_b"
      },
      {
        "text": "CAVE ENTRANCE",
        "localX": 57,
        "localZ": 57,
        "sourceObject": "mine_tnl_entrance"
      },
      {
        "text": "WATCHTOWER",
        "localX": -60.924995,
        "localZ": 32.952026,
        "sourceObject": "watch_tower_d"
      },
      {
        "text": "MAIN TUNNEL ENTRANCE",
        "localX": -13.5,
        "localZ": -21,
        "sourceObject": "tunnel.single.entrance"
      },
      {
        "text": "CAVE ENTRANCE",
        "localX": -81,
        "localZ": -60,
        "sourceObject": "mine_tnl_entrance"
      }
    ]
  },
  {
    "prefabId": 3968358155,
    "tokenPrefixes": [
      "arcticbase",
      "arcticresearch"
    ],
    "sourceRoot": "arctic_research_base_a.prefab",
    "sourceScene": 15,
    "points": [
      {
        "text": "WIND TURBINE",
        "localX": -18.5,
        "localZ": -36.75,
        "sourceObject": "wind_turbine_base"
      },
      {
        "text": "WIND TURBINE",
        "localX": -45.5,
        "localZ": -35.625,
        "sourceObject": "wind_turbine_base"
      },
      {
        "text": "GOLF BALL",
        "localX": 14.5,
        "localZ": -23.5,
        "sourceObject": "dome_radar_a"
      },
      {
        "text": "COMMS TOWER",
        "localX": 31.63,
        "localZ": 25.5,
        "sourceObject": "comms_tower"
      },
      {
        "text": "WIND TURBINE",
        "localX": 35.5,
        "localZ": -21.5,
        "sourceObject": "wind_turbine_base"
      }
    ]
  },
  {
    "prefabId": 1309495556,
    "tokenPrefixes": [
      "excavator",
      "giantexcavator"
    ],
    "sourceRoot": "excavator_1.prefab",
    "sourceScene": 15,
    "points": [
      {
        "text": "MAIN EXCAVATOR",
        "localX": 48.46,
        "localZ": -38.48,
        "sourceObject": "bucket_excavator"
      },
      {
        "text": "CABIN",
        "localX": 28.081001,
        "localZ": -17.063,
        "sourceObject": "excavator_cabin_a"
      },
      {
        "text": "TRAIN TUNNEL",
        "localX": -82.880005,
        "localZ": -52.7,
        "sourceObject": "corridor_train_tunnel_entrance_a (1)"
      },
      {
        "text": "CABIN",
        "localX": 11.560997,
        "localZ": 2.626999,
        "sourceObject": "excavator_cabin_a (1)"
      },
      {
        "text": "ORE OUTPUT 1",
        "localX": -69.97,
        "localZ": 21.739998,
        "sourceObject": "terrain_output_bucket"
      },
      {
        "text": "ORE OUTPUT 2",
        "localX": 62.309998,
        "localZ": 46.36,
        "sourceObject": "terrain_output_bucket"
      }
    ]
  },
  {
    "prefabId": 2200048243,
    "tokenPrefixes": [
      "junkyard"
    ],
    "sourceRoot": "junkyard_1.prefab",
    "sourceScene": 16,
    "points": [
      {
        "text": "EXCAVATOR CONTROL",
        "localX": -28.78,
        "localZ": -23.89,
        "sourceObject": "bucket_excavator_control"
      },
      {
        "text": "SAT DISH",
        "localX": 0.5,
        "localZ": 54.44,
        "sourceObject": "dish_radio"
      },
      {
        "text": "BROKEN CRANE",
        "localX": -35.695,
        "localZ": -6.924,
        "sourceObject": "oilrig_crane"
      }
    ]
  },
  {
    "prefabId": 3903103539,
    "tokenPrefixes": [
      "dome"
    ],
    "sourceRoot": "sphere_tank.prefab",
    "sourceScene": 16,
    "points": [
      {
        "text": "FUEL TANK",
        "localX": 27.347784,
        "localZ": 27.880663,
        "sourceObject": "spheretank_storage_tank"
      },
      {
        "text": "CRANE",
        "localX": 7.5,
        "localZ": 30,
        "sourceObject": "exterior_crane"
      },
      {
        "text": "FUEL TANK",
        "localX": 15.167785,
        "localZ": 36.230663,
        "sourceObject": "spheretank_storage_tank"
      },
      {
        "text": "FUEL TANK",
        "localX": 37.167786,
        "localZ": 43.95066,
        "sourceObject": "spheretank_storage_tank"
      }
    ]
  },
  {
    "prefabId": 182769745,
    "tokenPrefixes": [
      "satellitedish"
    ],
    "sourceRoot": "satellite_dish.prefab",
    "sourceScene": 17,
    "points": [
      {
        "text": "SATELLITE DISH",
        "localX": -12.679999,
        "localZ": 42.549995,
        "sourceObject": "dish_base"
      },
      {
        "text": "POWER GENERATOR",
        "localX": -27.956507,
        "localZ": -22.878029,
        "sourceObject": "power_generator_a"
      },
      {
        "text": "SATELLITE DISH",
        "localX": 56.25,
        "localZ": -7.060005,
        "sourceObject": "dish_base"
      },
      {
        "text": "SATELLITE DISH",
        "localX": -54.75,
        "localZ": -7.060005,
        "sourceObject": "dish_base"
      },
      {
        "text": "BLUE CARD SPAWN",
        "localX": -27.95651,
        "localZ": -22.878033,
        "sourceObject": "card_spawner_blue"
      }
    ]
  },
  {
    "prefabId": 2839094107,
    "tokenPrefixes": [
      "largeoilrig",
      "oilriglarge"
    ],
    "sourceRoot": "oilrig_2.prefab",
    "sourceScene": 17,
    "points": [
      {
        "text": "MOON POOL CRANE",
        "localX": 14.749012,
        "localZ": -14.740997,
        "sourceObject": "oilrig_moon_pool_crane"
      },
      {
        "text": "HELIPAD",
        "localX": 13.75,
        "localZ": -15.25,
        "sourceObject": "helipad"
      },
      {
        "text": "CRANE",
        "localX": 1.75,
        "localZ": -33.5,
        "sourceObject": "oilrig_crane (1)"
      }
    ]
  },
  {
    "prefabId": 3257319375,
    "tokenPrefixes": [
      "sewer"
    ],
    "sourceRoot": "radtown_small_3.prefab",
    "sourceScene": 17,
    "points": [
      {
        "text": "BLUE CARD SPAWN",
        "localX": -32.478004,
        "localZ": -37.612,
        "sourceObject": "card_spawner_blue"
      },
      {
        "text": "SEWER ROOM A",
        "localX": 18.25,
        "localZ": -56,
        "sourceObject": "sewer_bigroom_a"
      },
      {
        "text": "SEWER ROOM B",
        "localX": -19.25,
        "localZ": -51.5,
        "sourceObject": "sewer_bigroom_b"
      }
    ]
  },
  {
    "prefabId": 2720666271,
    "tokenPrefixes": [
      "airfield"
    ],
    "sourceRoot": "airfield_1.prefab",
    "sourceScene": 9,
    "points": [
      {
        "text": "HANGAR",
        "localX": -29.8799991607666,
        "localZ": 39,
        "sourceObject": "hangar_airfield",
        "sourceObjectId": 2352
      },
      {
        "text": "HANGAR",
        "localX": 9.119999885559082,
        "localZ": 39,
        "sourceObject": "hangar_airfield",
        "sourceObjectId": 8918
      },
      {
        "text": "HANGAR",
        "localX": 49.369998931884766,
        "localZ": 39,
        "sourceObject": "hangar_airfield",
        "sourceObjectId": 3409
      },
      {
        "text": "WATCHTOWER",
        "localX": -109.5,
        "localZ": 62,
        "sourceObject": "watch_tower_b",
        "sourceObjectId": 2486
      },
      {
        "text": "WATCHTOWER",
        "localX": 113,
        "localZ": 22,
        "sourceObject": "watch_tower_b",
        "sourceObjectId": 3285
      },
      {
        "text": "WATCHTOWER",
        "localX": 96.75,
        "localZ": -101,
        "sourceObject": "watch_tower_b",
        "sourceObjectId": 4635
      },
      {
        "text": "OFFICE",
        "localX": -16.030000686645508,
        "localZ": -89.80000305175781,
        "sourceObject": "office_bld_a_ext",
        "sourceObjectId": 4418
      },
      {
        "text": "RED CARD ROOM",
        "localX": 45.26300048828125,
        "localZ": -31.013999938964844,
        "sourceObject": "card_spawner_red",
        "sourceObjectId": 4521
      },
      {
        "text": "TRAIN TUNNEL",
        "localX": -156.63999938964844,
        "localZ": -92.48999786376953,
        "sourceObject": "corridor_train_tunnel_entrance_b",
        "sourceObjectId": 8942
      }
    ]
  }
];
