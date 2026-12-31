// Material classes shared by the GPU and static glTF. The compact class
// index travels next to the emissive bit. No extra draw per finish is needed.
export const finishes=[
 ['solid',.68,0],['roof',.46,.09],['glaze',.25,.013],['oak',.57,.015],
 ['cloth',.95,0],['paper',.93,0],['alloy',.32,.69],['leather',.51,0],
 ['interior',.74,0],['teak',.49,.011],['enamel',.29,.17],['rubber',.78,.015],['feather',.92,0],['shell',.64,0],['scales',.26,.23],['peel',.471,.012]
]
const codes=new Map()
function assign(code,ids){for(const id of ids.split(' '))codes.set(id,code)}
assign(1,'diner_roof record_roof inn_roof loft_roof market_roof cinema_roof service_roof roof_door roof_spine deck_package fuel_canopy')
assign(2,'diner_plate diner_espresso_cup espresso_cup loft_home_coffee loft_home_kettle inn_bath loft_bath diner_washroom')
assign(3,'diner_sauce_tray diner_cutting_board diner_bar inn_desk inn_keys inn_nightstand inn_wardrobe vanity_desk record_speaker record_low_table record_crate record_wall loft_table loft_home_board loft_kitchen cinema_cafe_table inn_stairs')
assign(4,'diner_napkin inn_bed inn_guest_towel inn_guest_pillow loft_bed loft_sofa loft_home_cushion loft_laundry inn_rug record_rug cinema_seat inn_settee record_booth court_kit_towel court_kit_bag deck_awning fiesta_umbrella turn_hat')
assign(5,'to_go record_sleeve art_journal vinyl_bag record_poster record_feature diner_poster inn_guest_ledger inn_painting cinema_poster cinema_stub cinema_popcorn cinema_soda market_poster market_carton diner_pantry_carton packing_case loft_home_weekly loft_home_journal turn_chart trail_chart wet_flyer')
assign(6,'pickup_grille pickup_lamp diner_knife diner_fork diner_stockpot diner_stove diner_sink diner_brewer desk_bell cinema_intercom cinema_mic cinema_scoop loft_home_lamp loft_home_paring loft_home_specs record_mixer record_turntable garage_tool pilot_house mooring_cleat cycle_drive cycle_lock cycle_hoop cycle_headlamp pier_ladder scope_binoculars turn_binocular turn_coin quay_scupper quay_stair guard_span parking_pole')
assign(7,'diner_banquette diner_stool coast_seat pickup_cabin pickup_steering vanity_stool cycle_saddle travel_case garage_stool')
assign(8,'diner_table diner_booth diner_till diner_pendant diner_pastry diner_tissues diner_rack record_till record_listener record_table inn_suite inn_guest_posy inn_guest_rotary inn_table travertine_table loft_studio loft_home_wash cinema_stage cinema_till cinema_printer cinema_ticket_booth cinema_concessions market_checkout market_drygoods')
assign(9,'slat_bench turn_settee cape_seat cape_mark trail_panel pier_deck pier_station cape_trail cape_landing cape_lookout market_crate market_stall turn_lower dock_chair fiesta_chair fiesta_table')
assign(11,'pickup_liner')
assign(10,'pickup_reel pickup_tail pickup_plate service_can pickup_cluster pickup_dial pickup_radio pickup_shifter pickup_indicator coast_convertible service_pickup pickup_fender taco_truck city_bicycle hydrant parking_clock press_box turn_flask soda_vendor reef_can cinema_fountain inn_cart sunjet_nozzle dock_bollard guard_post fuel_dispenser garage_caddy market_scale taco_agua tide_staff')
assign(2,'bin_liner soda_bottle')
assign(10,'discarded_can')
assign(1,'watch_canopy')
assign(3,'watch_desk watch_rack')
assign(4,'watch_flag watch_towel')
assign(5,'watch_chart watch_board')
assign(6,'watch_binoculars watch_aerial watch_clock')
assign(7,'watch_stool')
assign(9,'watch_wharf watch_steps tide_walk')
assign(10,'watch_rail watch_ring watch_kit watch_surf watch_beacon watch_radio watch_aid watch_room watch_float')
assign(2,'loft_home_vase')
assign(6,'helm_wheel bridge_dial throttle_lever')
assign(7,'helm_chair')
assign(8,'pilot_console fish_scope bridge_radio vhf_handset')
assign(4,'deck_vest')
assign(10,'catch_box')
assign(2,'flake_ice')
assign(14,'silver_catch lagoon_fish')
assign(6,'market_needle')
assign(5,'market_milk market_coffee market_cereal')
assign(2,'market_juice')
assign(10,'market_soda market_tin')
assign(15,'market_apple market_pear market_lemon market_orange market_mango market_lime')
assign(9,'pilot_locker')
assign(10,'pilot_slider')
assign(3,'loft_home_console loft_home_frame')
assign(4,'cinema_pelmet')
assign(5,'diner_kitchen_orders loft_home_books loft_home_post')
assign(6,'diner_pot diner_pressure')
assign(3,'diner_grouphead diner_tamper')
assign(10,'diner_grinder')
assign(8,'diner_printer diner_pinpad')
assign(6,'diner_milk_pitcher')
assign(6,'diner_hanging_tool cinema_sconce garage_parts_tray garage_strip')
assign(8,'cinema_speaker diner_jukebox')
assign(10,'diner_extinguisher garage_fluid')
const feathers=new Set('f1ecdf 939ea9 79858b 94a2a4 a8b4be 293643 879398 9daab4 c1cad1 d8d9d6 edece3 edece6 414b55 35414d'.split(' ').map(x=>'#'+x))
const tyres=new Set(['coast_wheel','pickup_wheel','taco_wheel','cycle_wheel','dock_buffer','boat_fender'])
export function finishFor(id,part,roof=false){
 if(part.role==='enameled')return 10
 if(part.role==='sugar')return 2
 if(part.role==='crumb')return 0
 if(part.lit||part.surface||part.color==='#94d6ee')return 0
 if(part.texture||part.role==='paper')return 5
 if(id==='cape_gull'){
  if(part.color==='#21252b'||part.color==='#fffffc')return 2
  return feathers.has(part.color)?12:8
 }
 if(['acorn_patch','blue_mussel','reef_star','tide_scallop','rock_urchin','tide_anemone','stone_crab'].includes(id))return 13
 const c=codes.get(id)??(roof?1:0)
 if(c===0&&!tyres.has(id))return 0
 if(c===1||c===5)return c
 const n=parseInt(part.color.slice(1),16),r=n>>>16,g=n>>8&255,b=n&255
 const low=Math.min(r,g,b),high=Math.max(r,g,b)
 if(tyres.has(id))return high<82?11:low>189?2:6
 if(c===15)return part.role==='tint'?15:8
 if(c===6)return high<68?11:c
 if(c===3||c===9){
  if(b>r-10||g>r+13||low>181)return high>120?6:8
  return c
 }
 if(c===7||c===10||c===8||c===4){
  if(c!==4&&high-low<49&&low>83&&high<234)return 6
  if(c===4&&r>g+25&&g>b+25&&r<168)return 3
 }
 return c
}
