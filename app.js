import {displayPlan} from './display.js'
import {catalog,library,cellTag,survey,surveyCells,cayOrigin} from './recipe.js'
import {connectSky} from './sunlight.js'
import {sectionTool} from './section-tool.js'
import {prepareDistrict,ModelCache} from './prefill.js'
import {walkStrips} from './spacing.js'
import {mapUI,sections,sectionFor,touchesWaves} from './map-ui.js'
import {walker} from './stroll.js'
import {placementUI} from './place-ui.js'
import {isAdded} from './placements.js'
import {walkSurface} from './walk-surface.js'
import {viewer} from './render.js'
import {cameraCard} from './stills.js'
import {OrbitControls} from './vendor/OrbitControls.js'
import {Vector3,Box3,Matrix4} from 'three'
const $=s=>document.querySelector(s),canvas=$('#stage'),view=viewer(canvas),camera=view.camera,orbit=new OrbitControls(camera,canvas)
const cache=new ModelCache()
let dirty=true,weather=1,current=0,bounds,cut=false,lower=false,indoor=false
orbit.addEventListener('change',()=>{adjustNear();dirty=true})
canvas.addEventListener('wheel',e=>{
 if(!orbit.enabled||!e.deltaY)return
 e.stopImmediatePropagation();e.preventDefault()
 const dir=new Vector3().subVectors(camera.position,orbit.target)
 const r=dir.length()
 if(!r)return
 const lines=e.deltaMode===1?34:e.deltaMode===2?400:1
 const ticks=Math.max(-4,Math.min(4,e.deltaY*lines/100))
 const gain=e.altKey?.18:e.shiftKey?2.6:1
 const step=ticks*gain*Math.max(.32,Math.min(12,r*.127))
 // Preserve the orbit centre until we reach it, then dolly the entire
 // rig. This lets a single scroll carry us through a doorway or a shelf.
 const next=indoor?r:Math.max(Math.min(r,Math.max(.115,orbit.minDistance)),Math.min(orbit.maxDistance,r+step))
 dir.multiplyScalar(1/r)
 camera.position.addScaledVector(dir,step)
 orbit.target.addScaledVector(dir,step-(next-r))
 if(next<=.16||indoor||r<1.1&&next<.8){
  clearance=null
  camera.near=.006
  camera.updateProjectionMatrix()
 }
 orbit.update();adjustNear();dirty=true
},{capture:true,passive:false})
// Each shot has an eye, target and vertical field of view in the same metre space as the models.
const shots=[
 ['overview','全景',[164.2,145.3,80.2],[11.5,-2.08,13.44],39.2],
 ['solana','餐厅外观',[-8.64,3.558,10.236],[-6.164,2.865,-.03],49],
 ['diner','餐厅内景',[-7.342,1.851,-1.105],[-6.18,1.562,-5.692],70,1],
 ['tidal','唱片店外观',[9.46,4.843,10.227],[6.11,3.573,-.725],50],
 ['records','唱片店内景',[3.546,1.921,-1.35],[6.387,1.594,-5.87],68,1],
 ['street','沿街',[-18.2,4.21,8.42],[-1.18,2.385,2.665],44],
 ['cutaway','俯视',[17.02,215.7,17.862],[17,-.719,15],40.2],
 ['vending','汽水机',[-2.903,1.646,2.39],[-1.246,1.236,.59],64],
 ['booth','餐厅卡座',[-7.589,1.738,-2.445],[-10.031,1.179,-1.621],56,1],
 ['kitchen','开放后厨',[-3.181,1.931,-6.575],[-6.029,1.456,-7.397],69,1],
 ['vinyl','黑胶试听',[7.673,1.991,-3.983],[9.173,1.347,-7.498],69,1],
 ['car','敞篷车',[1.438,1.904,8.493],[5.438,.739,4.61],43],
 ['rear','背街检修',[-10.976,2.382,-10.125],[-5.166,1.91,-8.883],59],
 ['inn','二层旅馆',[-3.207,5.857,2.344],[-6.573,4.448,14.455],57.8],
 ['lobby','旅馆大堂',[-7.97,1.856,14.31],[-4.6,1.586,18.3],67,1],
 ['suite','二层客房',[-9.61,5.516,18.15],[-8.45,5.046,15.45],70,1],
 ['site','施工现场',[2.57,6.178,3.69],[7.32,1.926,17.44],46],
 ['digger','挖掘机',[7.635,3.047,11.521],[5.552,1.518,16.53],60.5],
 ['avenuelook','街道纵览',[22,6.87,6.04],[0,2.14,6.5],52],
 ['upper','二层平面',[-6.6,18.98,12.01],[-6.6,5.08,17.62],49],
 ['ground','首层平面',[-6.6,15.26,12.01],[-6.6,1.543,17.62],49],
 ['across','对街',[2.17,10.886,-4.816],[.264,3.15,15.741],49.1],
 ['yard','物料区',[.607,5.287,21.018],[5.231,1.024,18.95],57],
 ['bikes','街角单车',[2.75,1.70,3.69],[5.49,.78,2.47],45],
 ['walk','旅馆步道',[-12.3,2.35,11.83],[-4.8,1.18,11.91],60],
 ['garden','滨海花境',[-2.137,1.645,4.953],[-2.657,1.008,2.45],38],
 ['canopy','树冠',[7.7,5.72,6.09],[2.323,3.283,10.765],46],
 ['plaza','旅馆门前',[-6.7,14.88,7.05],[-6.51,.1,11.9],45],
 ['fronds','椰树羽叶',[19.41,10.32,6.58],[14.14,6.96,.46],48]
,['block','老街',[40.63,29.96,20.87],[0,1.8,6.63],38.2],
 ['harbor','南堤渔港',[13.66,17.69,63.213],[-7.836,1.792,32.86],46],
 ['cinema','影院外观',[-13.18,6.869,-4.413],[-29.43,5.922,-5.647],58],
 ['stalls','电影放映厅',[-31.792,2.666,-8.2],[-33.062,2.656,-.2],69,1],
 ['market','生鲜市场',[-15.898,3.985,17.862],[-28.746,2.312,18.448],50],
 ['produce','果蔬货架',[-27.469,1.926,17.956],[-32.053,1.526,19.866],74,1],
 ['tacos','夜市小吃摊',[-21.81,2.566,4.31],[-31.13,1.936,7.05],60],
 ['garage','日翼加油站',[-22.769,5.987,-22.12],[-7.85,2.263,-17.65],52],
 ['court','露天球场',[10.735,10.527,-7.215],[8,1.162,-18],58],
 ['lofts','海风公寓',[-13.700,7.296,-17.864],[-30.640,5.666,-19.297],53],
 ['apartment','公寓内景',[-27.643,5.336,-22.627],[-31.063,5.116,-23.548],72,1],
 ['west','剧院街',[-13.45,18.43,19.79],[-25.98,2.773,-4.81],49.9],
 ['marina','登船栈桥',[-10.248,2.166,49.936],[-15.624,-.143,38.576],54],
 ['beacon','南堤灯塔',[30.224,9.773,52.506],[15.09,4.838,41.836],49],
 ['tracks','履带印',[4.081,6.781,12.875],[4.21,.56,14.753],49],
 ['foyer','影院门厅',[-27.922,1.906,-8.9],[-29.642,1.606,-2.78],72,1]
,['alley','后巷回收点',[-14.613,1.593,-7.048],[-12.666,.778,-4.684],56],
 ['crate','二手黑胶摊',[2.062,1.258,1.961],[3.56,.667,.145],54],
 ['fish','栈桥钓位',[-30.347,-.016,47.453],[-30.42,-1.269,44.694],51]
,['city','城区',[92.16,70.389,15.425],[-7.214,.146,-10.236],42.4],
 ['turn','滨水回车场',[39.94,15.221,14.471],[21.337,1.169,6.363],48],
 ['cape','自然海岬',[54.142,10.626,-.511],[36.811,.435,-14.298],56],
 ['landing','潮滩栈桥',[28.897,2.014,-6.166],[21.37,-.361,-14.446],58],
 ['wall','高驳岸',[-2.049,1.249,35.877],[-11.993,-.391,26.533],49],
 ['end','码头停车区',[-18.038,11.869,12.104],[-18.515,.285,20.11],57],
 ['waves','海面涌浪',[28.169,1.517,61.485],[8.967,1.096,39.446],57.5],
 ['island','弯月沙洲',[47.312,6.222,52.163],[34.616,.901,39.393],61.8],
 ['reef','海蚀拱门',[-4.617,-.196,64.125],[-2.784,-.841,55.546],54],
 ['surf','礁石拍浪',[24.266,-.073,50.754],[34.239,-2.196,43.806],44],
 ['lookout','海岬观景台',[43.183,5.264,-13.908],[39.62,3.52,-18.06],49],
 ['flight','护栏银鸥',[41.43,4.3,-18.64],[40.795,4.042,-19.706],31.5],
 ['trail','松林石阶',[29.503,.54,-11.65],[35.862,.62,-12.764],56],
 ['tideline','礁石潮池',[43.88,-.327,-4.27],[42.732,-2.302,-7.457],49],
 ['lens','灯塔透镜',[13.36,9.82,38.38],[16.554,9.102,41.71],46],
 ['beaconview','航标外廊',[9.6,6.7,30],[16.554,5.509,41.71],58],
 ['pier','浮桥泊位',[-10.4,2.44,47.56],[-16.28,-.94,39.7],46],
 ['burger','汉堡套餐',[-3.202,1.65,-.883],[-2.38,1.203,-1.33],45.1,1],
 ['mix','混音台',[8.966,2.16,-6.984],[9.003,1.354,-8.043],47,1],
 ['turntable','黑胶唱盘',[9.622,1.851,-7.476],[9.501,1.383,-7.971],44.5,1],
 ['fruits','水果摊',[-23.74,1.83,21.251],[-26.17,1.305,21.997],45],
 ['scale','台秤',[-27.359,2.31,21.496],[-28.6,1.765,22.291],49.5,1],
 ['steering','敞篷车内饰',[6.682,2.116,6.111],[4.718,.812,4.976],46],
 ['cockpit','挖机驾驶室',[4.449,3.482,13.552],[4.11,2.118,15.939],50],
 ['tickets','售票处',[-23.922,1.916,-6.72],[-26.052,1.741,-5.35],47],
 ['projector','电影放映机',[-31.933,6.623,-7.71],[-33.021,6.949,-9.21],42,1],
 ['balcony','公寓阳台',[-24.350,5.793,-21.164],[-26.585,4.721,-23.315],52],
 ['doorway','公寓门廊',[-25.540,1.766,-19.297],[-28.650,1.746,-19.687],51],
 ['linen','旅馆床品',[-10.398,5.6,16.144],[-7.454,4.993,15.477],51,1],
 ['ledger','旅馆前台',[-5.195,2.712,15.392],[-3.787,1.239,17.768],46,1],
 ['pickup','维修皮卡',[-15.86,2.33,-18.29],[-10.426,.99,-22.61],35],
 ['taqueria','餐车窗口',[-27.696,2.247,6.134],[-31.202,2.016,6.967],32],
 ['tortilla','玉米卷拼盘',[-26.648,1.631,3.557],[-28.325,1.122,3.384],31],
 ['repairs','维修工位',[-7.5,1.76,-22.35],[-2.43,1.49,-22.49],41],
 ['repairtools','工具台',[-2.178,1.735,-23.695],[-.054,1.661,-22.959],39,1],
 ['optic','双筒观景镜',[40.667,4.582,-16.287],[40.205,4.11,-17.285],40],
 ['guide','步道导览牌',[38.761,5.072,-17.926],[37.544,4.083,-18.035],43],
 ['chain','单车传动',[10.89,1.144,9.08],[11.775,.596,10.54],32],
 ['hoop','球架与篮网',[9.799,3.92,-21.491],[8,3.45,-23.808],46],
 ['courtside','球场看台',[7.656,2.397,-15.277],[8.31,1.024,-11.094],52],
 ['yucca','丝兰花葶',[35.635,-.76,-8.057],[34.697,-1.333,-9.657],47],
 ['seagarden','滩脊花丛',[35.844,-1.098,-8.813],[35.375,-1.735,-9.606],43],
 ['home','公寓 302 室',[-27.570,8.66,-22.527],[-29.140,8.03,-23.817],56,1],
 ['reader','周刊与眼镜',[-28.828,8.02,-23.709],[-29.310,7.658,-23.474],45,1],
 ['pantry','公寓小厨房',[-30.329,8.784,-22.286],[-31.508,8.216,-21.226],39,1],
 ['cashier','售票窗口',[-24.012,1.893,-5.43],[-25.938,1.684,-5.35],35],
 ['snack','影院零食吧',[-27.392,2.006,-3.13],[-29.296,2.001,-3.14],72,1],
 ['sodabar','汽水与纸杯',[-28.132,1.926,-2.14],[-29.229,1.885,-1.9],57,1],
 ['theater','影院排座',[-31.618,1.855,-3.982],[-31.818,1.377,-4.58],53,1],
 ['strawhat','长椅与草帽',[25.81,1.23,13.665],[25.513,.747,12.685],40],
 ['coin','观景投币口',[28.861,1.036,6.138],[30.111,.769,5.52],39],
 ['foredeck','船首锚机',[-12.734,3.4,43.182],[-13.86,-1.612,42.153],29],
 ['petals','花池与覆土',[-8.431,1.666,4.238],[-9.055,1.13,2.485],41],
 ['recycling','后巷回收点',[-7.283,1.237,-11.232],[-6.942,.574,-9.265],41],
 ['skateboard','路缘滑板',[8.165,.589,2.781],[7.616,.292,1.991],51],
 ['tools','木工台钳',[11.017,2.556,18.174],[11.276,1.696,19.121],60],
 ['mixer','搅拌机',[1.175,1.856,15.442],[1.93,1.281,16.965],62],
 ['spool','施工绕线盘',[1.14,1.473,13.85],[1.796,.838,15.165],55],
 ['scaffold','临边脚手架',[6.941,2.785,14.486],[10.806,2.859,17.439],53],
 ['staff','潮位与爬梯',[-8.17,-.447,30.06],[-10.4,-1.08,26.633],45.7],
 ['brake','轮胎防撞垫',[-8.413,-.456,28.909],[-6.199,-1.167,26.627],38.6],
 ['junction','风帆岬过街',[12.743,13.027,9.538],[16.31,.26,6.397],44],
 ['power','浮桥岸电箱',[-17.119,-.79,35.97],[-15.99,-1.25,35.548],48],
 ['boarding','木栈桥登船梯',[-16.93,1.573,26.974],[-16.3,-.834,31.405],56],
 ['rescue','浮桥下水梯',[-5.64,-1.107,44.82],[-4.42,-1.87,43.566],42],
 ['armor','防波堤抛石',[20.126,-1.068,38.505],[18.463,-2.085,40.252],34],
 ['blooms','鹤望兰和花苞',[-8.541,1.546,4.12],[-9.039,1.139,2.484],38],
 ['watch','七号海巡站',[32.701,4.013,.981],[24.697,1.36,-8.505],45],
 ['wdeck','巡站入口',[23.774,.609,-15.047],[24.917,1.359,-10.117],64],
 ['watchroom','值守室内',[24.987,1.419,-9.981],[24.388,.942,-7.986],73,1],
 ['vhf','潮汐值班桌',[24.141,1.239,-8.949],[23.886,.724,-8.027],54,1],
 ['patrol','救援装备',[26.687,1.377,-5.186],[25.668,.792,-7.564],59],
 ['outlook','外海瞭望',[24.695,1.646,-8.883],[24.687,.342,-1.337],77,1],
 ['fireplug','消防栓链环',[-3.244,1.254,3.55],[-4.314,.723,2.415],43],
 ['cover','井盖纹理',[-4.015,1.284,6.435],[-4.48,.024,5.55],43],
 ['lantern','双臂灯',[1.73,4.768,5.44],[.552,4.48,2.428],31],
 ['meter','停车表',[9.167,1.754,3.601],[8.824,1.497,2.63],32],
 ['fruitbox','生鲜果箱',[-23.702,1.847,20.101],[-26.036,1.257,21.958],39],
 ['limes','纸袋与台秤',[-27.505,2.326,22.376],[-28.635,1.719,22.636],44],
 ['baskets','镂空购物篮',[-28.852,1.33,17.37],[-27.777,.788,16.447],42],
 ['till','柜台与小票',[-27.573,2.182,19.686],[-28.578,1.589,21.688],43],
 ['tacodish','青柠餐桌',[-27.313,1.867,9.136],[-28.303,.979,9.977],49],
 ['cantina','餐车灯箱',[-26.12,2.306,6.46],[-31.71,2.197,7.984],47],
 ['umbrella','流苏伞',[-26.452,1.636,7.084],[-28.31,2.016,10.014],46],
 ['cabana','出餐窗口',[-27.15,2.343,6.576],[-31.117,1.659,7.771],54],
 ['gearshift','木纹仪表台',[6.14,1.74,5.753],[5.415,.831,4.98],42],
 ['fluids','汽修零件盘',[-.596,1.651,-23.157],[-.137,1.205,-22.997],39,1],
 ['vice','钢钳与滑杆',[-1.066,1.709,-22.681],[-.174,1.314,-22.161],36,1],
 ['jukebox','投币点唱机',[-8.375,1.942,-2.859],[-8.147,1.181,-.83],51,1],
 ['window45','朝街铭牌',[-8.76,3.274,2.586],[-8.21,1.582,-.612],24],
 ['teak','弧背长椅',[-2.184,1.514,12.794],[-3.473,.691,10.555],39.2],
 ['folio','随身读物',[-2.709,1.514,11.116],[-3.082,.706,10.571],35.2],
 ['coffee','瓷杯与拉花',[9.731,1.233,-5.605],[9.454,.798,-6.083],33.7,1],
 ['galley','炉台与汤锅',[-3.905,1.828,-6.875],[-7.110,1.707,-7.340],51,1],
 ['checks','手写餐单',[-7.85,1.853,-6.583],[-9.32,1.884,-6.822],36.8,1],
 ['dishes','备餐与洗配',[-4.513,2.065,-6.468],[-4.995,1.655,-7.895],53,1],
 ['premiere','开演前',[-32.94,2.66,-4.06],[-33.072,2.878,.65],58,1],
 ['albums','书架与玄关',[-29.584,5.255,-23.160],[-32.095,5.255,-22.547],51,1],
 ['bedding','床头灯下',[-32.511,5.110,-24.231],[-34.169,4.426,-23.782],60,1],
 ['cavern','拱下望港',[-3.84,-1.778,58.193],[-2.109,-1.14,54.048],64.3],
 ['barnacles','潮间藤壶',[-5.29,-1.703,56.851],[-5.257,-2.13,55.989],45.3],
 ['perch','岩脊栖鸥',[-2.254,1.266,56.017],[-3.492,1.012,55.379],34.5],
 ['helm','驾驶台',[-13.85,-.389,38.894],[-13.725,-.674,40.252],73,1],
 ['scopefish','探鱼声呐',[-13.951,-.591,39.741],[-14.037,-.811,40.36],42,1],
 ['steer','舵轮与仪表',[-13.702,-.523,39.47],[-13.498,-.861,40.041],49,1],
 ['shipradio','驾驶舱电台',[-13.592,-.263,39.681],[-13.556,-.183,40.305],51,1],
 ['aft','后甲板入口',[-13.916,-.424,37.493],[-13.91,-.777,39.222],62,1],
 ['vest','救生衣',[-13.836,-.592,39.542],[-14.354,-1.162,39.788],51,1],
 ['catch','甲板渔获',[-14.257,-.752,36.798],[-14.462,-1.583,37.026],55,1],
 ['shoal','银背竹荚鱼',[-14.354,-1.067,37.234],[-14.459,-1.552,37.036],47,1],
 ['orchard','日落苹果箱',[-25.412,1.774,23.433],[-25.85,1.118,23.231],48,1],
 ['needle','秤盘与指针',[-27.429,2.121,22.097],[-28.517,1.738,22.28],54,1],
 ['juice','玻璃果汁瓶',[-33.177,1.823,23.456],[-34.035,1.665,23.575],32,1],
 ['dairy','奶品柜',[-33.051,1.818,21.169],[-33.953,1.655,21.137],36,1],
 ['pops','冷藏汽水',[-33.284,1.816,17.43],[-34.022,1.607,17.397],29.5,1],
 ['pantrygoods','卷边食品罐',[-31.753,1.634,23.056],[-31.619,1.498,23.91],40,1],
 ['roast','烘焙咖啡',[-31.084,1.573,21.117],[-31.427,1.518,20.423],38,1],
 ['grains','谷物纸盒',[-31.582,1.657,18.775],[-31.349,1.513,19.492],38,1],
 ['starfish','壳滩海星',[31.292,-1.689,-6.734],[31.032,-2.051,-6.971],44.5],
 ['flutes','放射扇贝',[31.346,-1.748,-6.536],[31.356,-2.043,-6.849],39.4],
 ['apron','潮蚀块石',[-12.782,-1.297,29.93],[-12.921,-2.093,27.378],51.5],
 ['mussels','滩脊贻贝',[41.684,-1.747,-6.372],[41.546,-1.961,-6.509],33.2],
 ['shallows','浅水池心',[43.092,-1.337,-7.051],[42.796,-2.551,-7.387],56],
 ['urchin','浅礁海胆',[43.452,-1.931,-7.458],[43.255,-2.478,-7.837],38.6],
 ['anemone','潮池海葵',[43.753,-1.993,-7.131],[43.486,-2.473,-7.335],38.2],
 ['crab','彩纹岩蟹',[42.685,-2.204,-7.267],[42.441,-2.519,-7.359],35],
 ['nursery','沙洲幼鱼群',[40.154,-1.297,43.058],[40.301,-2.63,42.17],52],
 ['damsel','条纹雀鲷',[40.726,-2.121,42.281],[40.418,-2.625,42.032],28.45],
 ['inletgrass','沙洲海草床',[40.826,-1.194,44.158],[39.862,-2.628,42.834],58.9],
 ['below','水下雀鲷',[40.693,-2.55,42.296],[40.417,-2.611,42.03],38.27],
 ['canna','窗边美人蕉',[-8.681,1.394,-1.932],[-8.935,1.357,-.838],53.2,1],
 ['patina','黄铜花器',[-8.39,.873,-1.446],[-8.93,.605,-.844],38.5,1],
 ['brunch','海岸早茶',[-7.125,2.142,-3.531],[-6.541,1.718,-5.717],56,1],
 ['bakery','玻璃甜点柜',[-4.71,1.947,-4.764],[-5.41,1.704,-5.77],41.6,1],
 ['icing','手淋糖霜',[-5.296,1.910,-5.466],[-5.417,1.78,-5.769],28,1],
 ['brewer','双头咖啡机',[-7.85,2.136,-4.334],[-8.507,1.796,-5.838],39.1,1],
 ['crema','浓缩与奶沫',[-8.506,1.797,-5.538],[-8.308,1.646,-5.767],35.2,1],
 ['pos','收银与小票',[-2.972,2.112,-4.69],[-3.496,1.70,-5.741],41.6,1],
 ['grinding','磨豆与奶缸',[-6.334,1.956,-4.721],[-7.09,1.729,-5.794],42,1],
 ['dose','磨豆机豆仓',[-6.935,2.157,-5.469],[-7.205,1.992,-5.864],36.2,1],
 ['dialbar','压力表',[-8.205,2.028,-5.273],[-8.219,1.959,-5.641],37,1],
 ['tamper','压粉与打奶',[-6.539,1.89,-5.426],[-6.814,1.515,-5.786],39,1],
 ['ticketroll','热敏小票',[-2.959,1.925,-5.412],[-3.144,1.811,-5.695],37.5,1],
 ['pinpad','刷卡终端',[-3.61,1.885,-5.358],[-3.805,1.572,-5.647],27.2,1],
 ['bottles','冷柜瓶盖',[-8.442,1.396,-7.052],[-8.408,1.25,-7.628],35.1,1],
 ['cooler','瓶装果饮',[-8.216,1.843,-6.329],[-8.653,1.516,-7.703],49.8,1],
 ['trucknose','翼标与前脸',[-15.23705,1.23,-20.76179],[-12.64477,0.772,-22.51549],31.7,1],
 ['trucklights','压纹圆灯',[-13.36194,0.988,-21.45788],[-12.75474,0.799,-21.88765],43.6,1],
 ['truckcab','皮卡驾驶室',[-9.95443,1.513,-23.14061],[-10.55981,1.203,-22.40983],57,1],
 ['truckpanel','皮卡仪表',[-9.97772,1.456,-22.22112],[-10.51175,1.249,-22.21858],54,1],
 ['truckradio','车载收音机',[-10.32516,1.324,-22.74563],[-10.66471,1.223,-22.65219],33,1],
 ['truckbed','木质货箱',[-5.2533,2.512,-24.60802],[-9.00636,0.815,-22.5187],38.9,1],
 ['gauges','转速与时速',[-10.51504,1.316,-22.23653],[-10.65284,1.23,-22.22332],71.5,1],
 ['stick','手动换挡',[-10.18614,1.377,-22.87087],[-10.43904,1.163,-22.54978],37.3,1],
 ['baycan','油桶与搁架',[-7.92628,1.669,-23.4601],[-9.28412,1.149,-22.68928],42.7,1],
 ['tailgate','尾门与灯组',[-7.23676,1.223,-23.9332],[-8.14902,0.824,-23.25451],41.1,1],
 ['works','市政维修车',[-17.6884,2.691,-11.1324],[-20.5255,0.959,-6.8231],39.5,1],
 ['roadkit','工具与路锥',[-21.2134,2.525,-9.2897],[-20.5478,1.037,-7.7939],43.8,1],
 ['reel','便携电缆盘',[-20.9852,1.591,-8.004],[-20.5544,1.099,-7.5776],44.2,1],
 ['quaytruck','码头送货车',[-23.1452,2.472,14.226],[-20.2874,0.981,18.276],41.6,1],
 ['rainroof','餐厅屋面积水',[-2.55,7.024,-.418],[-6.4,4.42,-4.317],51],
 ['rainblock','屋顶与街道积水',[-13.539,16.829,13.446],[-5.055,2.67,.393],45],
 ['rainpaving','路缘浅洼',[-.382,2.847,27.929],[-2.656,.2,24.943],48],
 ['puddles','雨后斑马线',[-13.44,3.25,7.04],[-10.033,.16,3.694],47],
 ['rainwalk','霓虹水洼',[-4.629,1.268,7.526],[-2.016,.386,3.029],46],
 ['breakers','拍岸回浪',[-6.508,-.487,31.657],[-9.398,-1.925,26.554],40],
 ['quayrain','雨夜岸灯',[1.362,6.984,37.366],[-2.106,-.664,26.18],43],
 ['whitecaps','湾口白浪',[10.28,1.126,50.247],[23.307,-2.386,43.675],46],
 ['north','北街',[-.084,22.873,-16.833],[-19.057,1.028,-35.144],52],
 ['marsh','湿地',[24.971,10.611,-47.773],[9.986,-1.223,-34.873],54],
 ['wetedge','湿地衔接',[14.7,36,-34.44],[9.6,0,-34.44],53],
 ['reedwalk','潮沟步道',[3.083,1.835,-33.923],[14.871,-.072,-34.37],66],
 ['amber','琥珀巷咖啡',[-21.906,2.746,-29.096],[-30.749,2.216,-32.441],54],
 ['amberroom','烘焙坊室内',[-28.684,1.876,-32.236],[-33.156,1.556,-31.152],73,1],
 ['foamy','白沫冲浪店',[-21.217,3.876,-39.12],[-29.042,2.261,-43.832],56],
 ['field','湿地访客中心',[-17.497,3.425,-37.153],[-8.664,2.192,-31.901],58],
 ['iced','冰床与缆绳',[-20.7132,2.624,16.046],[-20.2981,1.023,17.3871],48.1,1]
]
shots.push(['westbay','西湾海岸',[-99,38,-8],[-39,-.75,-11],53],['strand','落霞浅滩',[-60.9,.94,8.6],[-47.1,1.18,-3.65],64])
for(const [id,,eye,target] of shots){
 if(['tacos','taqueria','tortilla','tacodish','cantina','umbrella','cabana'].includes(id))for(const p of [eye,target]){
  p[0]=-80.64-p[0];p[2]=-6.87-p[2]
 }
 const sand=['island','surf','nursery','damsel','inletgrass','below'].includes(id)
 if(sand||['reef','cavern','barnacles','perch'].includes(id))for(const point of [eye,target]){
  if(sand)point[0]+=cayOrigin.x-35.402
  point[2]+=sand?cayOrigin.z-39.69:16
 }
}
shots.push(['goldensand','阳光沙滩',[-78,14,-5],[-53,-.3,-16],53],['westrow','西湾店街',[-49,10,-46.5],[-34,2.65,-33.6],58],['quaystrand','港湾潮线',[-32,68,26.86],[-32,-1.2,26.5],40],['sandbar','沙嘴与栈桥',[-33,21,51],[-33,-1,29],51],['suncoast','西岸潮线',[-83,66,-8],[-51,-1,-8],58],['keybay','椰岛与阳光沙滩',[-43,44,92],[-41,-1,41],54],['fruitplaza','北街果市',[-23.1,11.7,-40.36],[-9.39,0,-52.76],46])
const rainShot=shots.findIndex(s=>s[0]==='rainblock')
const mainShots=[0,48,shots.findIndex(s=>s[0]==='westbay'),shots.findIndex(s=>s[0]==='goldensand'),shots.findIndex(a=>a[0]==='north'),shots.findIndex(a=>a[0]==='marsh'),rainShot,40,49,30,50,54,16,6]
const detail=document.createElement('details')
detail.innerHTML='<summary>特写 ⌃</summary><div class="shot-menu"><label class="shot-query"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input type="search" placeholder="搜索机位" aria-label="搜索机位" autocomplete="off"><output aria-live="polite"></output></label><nav aria-label="机位分组"></nav><section aria-label="特写机位"></section></div>'
document.addEventListener('pointerdown',e=>{if(!detail.contains(e.target))detail.open=false})
document.addEventListener('keydown',e=>{if(e.key==='Escape')detail.open=false})

import {ROOT,parent,lineage,inside,assetTarget,matchingInstances,compose,serialize,deserialize,serializePlot,replaceFinish,branchPlan,recoverBranch} from './scene-state.js'
// The same world supplies the hierarchy, the local camera and the district camera.
const storeName='palm-bay.scene.edits.v1'
let edits={},storageOK=true
try{
 const data=localStorage.getItem(storeName)
 if(data)edits=deserialize(data)
}catch{storageOK=false}
const startup=performance.now()
const stage=(title,fraction,detail='')=>{
 $('#loadTitle').textContent=title
 $('#loadNote').textContent=detail
 $('#loadBar').value=fraction
}
let linkTime=0
const programs=view.precook().then(()=>{linkTime=performance.now()-startup})
const parallel=await prepareDistrict(cache,(f,n,total)=>stage('生成模型',f*.79,n+' / '+total))
const built=performance.now()
stage('组装街区',.82,'衔接地形与摆放实例')
const breathe=()=>new Promise(resolve=>{const c=new MessageChannel();c.port1.onmessage=()=>{c.port1.close();c.port2.close();resolve()};c.port2.postMessage(null)})
await breathe()
let state=compose(cache,edits),selected=ROOT,frame=ROOT,focus=false,shown=[],lastWorld
let highlighted=true,noticeTimer,paintTimer,sheltered=false,tight=false,windEnabled=true
const node=k=>state.index.get(k)
const nameOf=k=>catalog[node(k).id].name
const padded=i=>String(i).padStart(2,'0')
const titleOf=k=>nameOf(k)+(node(k).id.startsWith('tile_')?' '+cellTag(node(k).params.cell):state.siblings(k).length>1?' '+padded(node(k).ordinal):'')
const groupOf=k=>state.groups.get(k)
const shotLabels={[rainShot]:'积水',49:'回车场',50:'海岬',54:'涌浪',16:'工地',30:'渔港',31:'影院',33:'市场',35:'夜市',36:'加油站',37:'球场'}
const isBuilding=k=>['solana_diner','tidal_records','palm_inn','inn_upper','coral_cinema','bay_market','surf_lofts','service_garage','watch_station','watch_room','pilot_house','north_roast','north_depot','north_surf','port_beacon'].includes(node(k)?.id)

function interior(key){
 const parents=lineage(key).slice(0,-1)
 const room=parents.some(isBuilding)
 const outdoor=parents.concat(key).some(k=>['diner_roof','record_roof','inn_roof','inn_casement','inn_sconce','inn_portal','inn_balcony','diner_entry','diner_exit','cinema_beacon','cinema_marquee','cinema_poster','cinema_ticket_booth','cinema_roof','market_roof','market_awning','market_stall','market_crown','loft_roof','loft_balcony','loft_awning','loft_sign','service_roof','fuel_canopy','watch_steps','watch_wharf','watch_canopy','watch_board','watch_rack','watch_ring','watch_float'].includes(node(k).id))
 return room&&!outdoor
}
function showNotice(text){
 const n=$('#notice')
 n.hidden=false;n.textContent=text
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.hidden=true,2300)
}
function button(text,click,aria){
 const b=document.createElement('button')
 b.textContent=text;b.onclick=click
 if(aria)b.setAttribute('aria-label',aria)
 return b
}
function applyLayers(){
 $('#cut').hidden=false
 $('#cut').textContent=cut?'合上屋顶':'揭开屋顶'
 $('#cut').classList.toggle('on',cut)
 $('#level').hidden=!cut
 $('#level').textContent=lower?'显示二层':'查看首层'
 view.cover(cut,lower)
 dirty=true
}
function dimensions(nodes,key,angle=0){
 const box=new Box3(),rotation=new Matrix4().makeRotationY(-angle)
 for(const n of nodes){
  if(!inside(n.key,key)||!n.model.pos.length)continue
  const g=n.model
  g.extent??=new Box3().setFromArray(g.pos)
  const m=new Matrix4().makeRotationY(n.a).setPosition(n.x,n.y,n.z).premultiply(rotation)
  box.union(g.extent.clone().applyMatrix4(m))
 }
 return box
}
function fitBox(box,angle,elevation,fill){
 const center=box.getCenter(new Vector3()),ext=box.getSize(new Vector3()).multiplyScalar(.5)
 const tan=Math.tan(camera.fov*Math.PI/360)
 let radius=.04
 for(const A of [-1,1])for(const B of [-1,1])for(const C of [-1,1]){
   const i=ext.x*A,j=ext.y*B,k=ext.z*C
   const dx=i*Math.cos(angle)-k*Math.sin(angle),along=k*Math.cos(angle)+i*Math.sin(angle)
   const dist=along*Math.cos(elevation)+j*Math.sin(elevation),up=j*Math.cos(elevation)-along*Math.sin(elevation)
   radius=Math.max(radius,dist+Math.max(Math.abs(up),Math.abs(dx)/((canvas.clientWidth-$('aside').offsetWidth-$('article').offsetWidth-46)/canvas.clientHeight))/(tan*fill))
 }
 const pos=new Vector3().setFromSphericalCoords(radius,Math.PI/2-elevation,angle).add(center)
 return [pos,center]
}
let clearance=null
// Small interiors have almost no spare camera depth. Use the occupied
// vertices in the current view direction so the near plane can pass a
// neighboring seat without cutting the controls in front of it.
let instrumentClip=false,cabinFrame=null
function setCamera(){
 const preset=!focus
 const [,name,eye,target,fov,insideShot]=shots[current]
 let pos,center
 indoor=preset&&!!insideShot
 camera.clearViewOffset()
 camera.fov=preset?fov:tight?42:49
 const w=canvas.clientWidth,h=canvas.clientHeight
 const aspect=w/h
 const tray=$('#groundScope'),gap=tray&&!tray.hidden?tray.offsetHeight+24:0
 const dx=($('article').offsetWidth-$('aside').offsetWidth)/2
 camera.setViewOffset(w,h,dx,preset?(current===0?h*.033:current===6?h*-.025+gap/2:0):gap*.36-6,w,h)
 orbit.maxPolarAngle=indoor||!preset?Math.PI*.89:Math.PI*.496
 clearance=null;instrumentClip=false;cabinFrame=null
 if(preset){
  pos=new Vector3(...eye);center=new Vector3(...target)
  if(!indoor){
   const openWidth=w-$('aside').offsetWidth-$('article').offsetWidth-32
   const fit=current===6?Math.max(1,.96*h/openWidth,h/Math.max(246,h-231-gap)*(gap?.856:.796)):current===0?Math.max(1.083,1.099*h/openWidth):Math.max(1,(current===21?1.92:current===5?1.48:current===6?1.45:current===16?1.6:1.375)/aspect)
   if([1,3,13,16,17,7,11,21,31,33,35,36,37,38,41,42,43,54,55,56,57].includes(current))camera.fov=Math.min(111,Math.atan(Math.tan(fov*Math.PI/360)*fit)*360/Math.PI)
   else pos.sub(center).multiplyScalar(fit).add(center)
  }
 }else{
  const n=node(frame),path=lineage(frame).map(node)
  const booth=path.find(p=>p.id==='diner_booth')
  const cycles=path.find(p=>p.id==='cycle_stop')
  const box=dimensions(shown,frame),ext=box.getSize(new Vector3())
  const isRoom=interior(frame),size=Math.max(ext.x,ext.y,ext.z)
  const overhead=isRoom&&!booth&&(n.id==='inn_upper'||ext.x+ext.z>2.3&&ext.y<2.4&&!['record_wall','inn_wardrobe','inn_door','inn_painting','diner_cooler','diner_jukebox'].includes(n.id))
  let angle=booth?booth.a+.12:cycles?cycles.a-1.03:n.a+(overhead?.17:.35)
  let elevation=booth?(size>.49?.43:.52):overhead?1.19:isRoom?.278:cycles?.49:.319
  if(n.id.startsWith('tile_')){
    angle=.35;elevation=tight?.76:1.144
    const y=state.height(n.x,n.z),flood=n.model.parts.some(p=>p.surface==='water')
    const ground=flood?Math.max(survey.sea,y):y
    box.min.set(n.x-1,ground-.18,n.z-1);box.max.set(n.x+1,ground+.21,n.z+1)
  }
  if(n.id==='feather_palm'||n.id==='sea_grape'){
    angle=Math.abs(n.x)>11?Math.sign(n.x)*1.55:n.z<0?Math.PI:n.z>6?2.18:.35
    elevation=.34
  }
  if(booth&&path.some(v=>v.id==='diner_condiments')){angle=booth.a+.62;elevation=.98}
  if(n.id==='press_box'||n.id==='slat_bench'){angle=n.a+.68;elevation=.45}
  if(path.some(v=>v.id==='bloom_trough')){
    const planter=path.find(v=>v.id==='bloom_trough')
    angle=planter.a+(n.id==='fountain_grass'?(Math.cos(planter.a)*(n.x-planter.x)>0?.92:-.92):.22)
    elevation=n.id==='fountain_grass'?1.01:.42
  }
  if(['solana_diner','tidal_records','palm_inn','bay_site','coral_cinema','bay_market','surf_lofts','bay_service','sunset_fair'].includes(n.id)){elevation=.52;angle=n.a+(n.x<0?.19:-.23)}
  if(['palm_marina','pier_station','harbor_boat','berthed_launch'].includes(n.id)){angle=n.a+.67;elevation=.464}
  if(['crawler_chassis','crawler_marks'].includes(n.id)){angle=n.a+.116;elevation=1.223}
  if(['boulevard_base','terrazzo_walk','reflective_divider','crosswalk','harbor_water','quay_walk','west_plaza','palm_court'].includes(n.id)){angle=.04;elevation=1.15}
  const cabin=path.find(v=>v.id==='pilot_house')
  if(isRoom&&cabin){
    angle=n.a+.09
    elevation=.156
    if(['helm_wheel','bridge_dial'].includes(n.id)){angle-=.326;elevation=.425}
    if(n.id==='helm_chair'){angle=n.a-.781;elevation=.55}
    if(n.id==='throttle_lever'){angle+=.49;elevation=.78}
    if(['bridge_radio','vhf_handset'].includes(n.id))elevation=-.19
    if(n.id==='pilot_console'){angle=n.a+.015;elevation=.37}
    cabinFrame=cabin
    instrumentClip=true
    if(n.id==='pilot_locker'||n.id==='deck_vest'){angle=n.a+(n.id==='deck_vest'?1.974:1.623);elevation=n.id==='deck_vest'?.974:.39}
  }
  const crate=path.find(q=>q.id==='market_harvest')
  if(crate){
   const crown=/~b\d\d$/.test(frame)
   const azimuth=Math.atan2(n.x-crate.x,n.z-crate.z)
   angle=n.id==='market_harvest'||crown?n.a+.288:azimuth
   elevation=n.id==='market_harvest'?.73:crown?.917:1.367
  }
  if(n.id==='market_needle'){angle=n.a+.175;elevation=.226}
  if(['silver_catch','flake_ice','catch_box'].includes(n.id)){elevation=n.id==='catch_box'?.956:1.334;angle=n.a+.14}
  if(path.some(v=>v.id==='cape_tidepool')||['reef_star','tide_scallop','blue_mussel','pool_mussels','sea_ribbon','ulva_frond','rock_urchin','tide_anemone','stone_crab'].includes(n.id)){
    angle=n.a+.24
    elevation=n.id==='stone_crab'?.846:n.id==='blue_mussel'?.682:1.074
  }
  if(n.id==='lagoon_fish'){angle=n.a+1.21;elevation=.742}
  if(n.id==='coast_convertible'){angle=-.97;elevation=.266}
  if(n.id==='reef_can'){angle=n.a+.16;elevation=.12}
  if(isRoom)camera.fov=56
  // In the truck, the visible face of the instruments points towards
  // the driver (-Z). The whole mounting travels with the truck's yaw.
  const dashboard=path.find(p=>p.id==='pickup_cabin'),truck=path.find(p=>p.id==='service_pickup')
  if(n.id==='service_pickup'){angle=n.a+.864;elevation=.331;camera.fov=tight?38:46}
  if(dashboard){
   angle=n.a+Math.PI+(n.id==='pickup_shifter'?.678:.163)
   elevation=n.id==='pickup_shifter'?.591:n.id==='pickup_steering'?.486:.217
   camera.fov=tight?40:49
  }
  if(n.id==='pickup_wheel'){angle=n.a+1.233;elevation=.246}
  if(truck&&['pickup_lamp','pickup_indicator','pickup_tail','pickup_plate','pickup_grille'].includes(n.id)){
   angle=n.a+.251;elevation=.201
  }
  if(truck&&!dashboard&&path.some(p=>['site_toolbox','garage_cone','watch_kit','rope_coil','service_can','pickup_liner'].includes(p.id))){
   angle=truck.a+3.418;elevation=.894
  }
  if(n.id==='pickup_reel'){angle=n.a+.568;elevation=.648}
  const fill=n.id.startsWith('tile_')?(tight?.68:.325):n.id==='coast_convertible'?(tight?.88:.746):tight?.73:frame!==selected?.592:Math.min(.636,.32+.172*Math.sqrt(size))
  ;[pos,center]=fitBox(box,angle,elevation,fill)
  if(n.id==='lagoon_fish'&&center.y<survey.sea-.169){
   const h=Math.min(survey.sea-.137,center.y+.089)
   const d=Math.sqrt(Math.max(.001,pos.distanceToSquared(center)-(h-center.y)**2))
   pos.set(center.x+Math.sin(angle)*d,h,center.z+Math.cos(angle)*d)
  }
  if(isRoom||path.some(v=>v.id==='bay_site')||size<1.2||n.id==='press_box'||n.id==='slat_bench')clearance=ext.clone().multiplyScalar(.5)
  if(booth&&size<.75||crate||n.id==='market_needle'||n.y<survey.sea+.208&&!isRoom)clearance=null
  if(dashboard){
   if(n.id==='pickup_cabin'){
    const place=(x,y,z)=>new Vector3(x,y,z).applyAxisAngle(new Vector3(0,1,0),n.a).add(new Vector3(n.x,n.y,n.z))
    pos=place(-.594,.512,-.473);center=place(.206,.193,.152)
    camera.fov=(tight?46:57)*Math.min(1.16,Math.max(1,1.68/aspect));clearance=null
   }else clearance=ext.clone().multiplyScalar(.5)
  }
  if(cabinFrame){
   // Stage long items from a point in the clear aisle. Rotate these
   // coordinates with the parent cabin so every berth has the same view.
   const pose={
    pilot_console:[-.088,1.44,-.489,.143,.748,.53,77],
    pilot_locker:[.025,1.318,-.169,-.552,.412,-.204,68],
    helm_chair:[-.664,1.331,.429,.334,.753,-.105,72],
    helm_wheel:[.226,1.253,-.331,.364,.963,.244,56],
    throttle_lever:[.578,1.382,.361,.652,.949,.724,46]
   }[n.id]
   if(pose){
    const world=(k)=>new Vector3(...pose.slice(k,k+3)).applyAxisAngle(new Vector3(0,1,0),cabin.a).add(new Vector3(cabin.x,cabin.y,cabin.z))
    pos=world(0);center=world(3);camera.fov=pose[6]*(tight?.804:1)*Math.min(1.17,Math.max(1,1.68/aspect))
   }
  }
 }
 sheltered=focus&&(interior(frame)||lineage(frame).some(k=>node(k)?.id==='pickup_cabin'))
 const r=pos.distanceTo(center)
 camera.near=Math.max(.00065,Math.min(.13,r*.028));camera.far=Math.max(245,r*6.1+17)
 camera.updateProjectionMatrix()
 orbit.target.copy(center);orbit.minDistance=Math.min(.145,r*.11);orbit.maxDistance=Math.max(90,r*4.2)
 camera.position.copy(pos)
 if(indoor){orbit.target.lerp(camera.position,.981);orbit.minDistance=.018;orbit.maxDistance=2.91}
 orbit.update();adjustNear();dirty=true
 $('#rain').hidden=indoor||sheltered
 viewHint()
 detail.querySelector('summary').textContent=preset&&!mainShots.includes(current)?name+' ⌃':'特写 ⌃'
 detail.classList.toggle('active',preset&&!mainShots.includes(current))
 for(const b of $('#shots').querySelectorAll('[data-shot]'))b.classList.toggle('on',preset&&+b.dataset.shot===current)
}
function adjustNear(){
 if(!clearance)return
 const a=camera.position.clone().sub(orbit.target),r=a.length()
 a.normalize()
 let depth=Math.abs(a.x)*clearance.x+Math.abs(a.y)*clearance.y+Math.abs(a.z)*clearance.z
 if(instrumentClip){
  const room=cabinFrame,p=camera.position
  const cos=Math.cos(room.a),sin=Math.sin(room.a)
  const x=(p.x-room.x)*cos-(p.z-room.z)*sin,z=(p.x-room.x)*sin+(p.z-room.z)*cos
  if(Math.abs(x)<.76&&p.y-room.y>.1&&p.y-room.y<1.92&&z<.81&&z>-.878){
   camera.near=Math.min(.029,Math.max(.002,r*.024))
   camera.updateProjectionMatrix()
   return
  }
  depth=0
  for(const n of shown){
   if(!inside(n.key,frame))continue
   const c=Math.cos(n.a),s=Math.sin(n.a),p=n.model.pos
   const u=a.x*c-a.z*s,v=a.x*s+a.z*c,b=orbit.target
   const offset=a.x*(n.x-b.x)+a.y*(n.y-b.y)+a.z*(n.z-b.z)
   for(let j=0;j<p.length;j+=3)depth=Math.max(depth,offset+u*p[j]+a.y*p[j+1]+v*p[j+2])
  }
 }
 camera.near=Math.max(.0009,r-depth-(instrumentClip?.012:Math.min(.34,.14*r)))
 camera.updateProjectionMatrix()
}
const renderProfile=$('#renderProfile'),renderQuality=$('#renderQuality'),renderSize=$('#renderSize')
const displayKey='palm-bay.display.v1'
try{
 const saved=localStorage.getItem(displayKey)
 if(['economy','hd','ultra'].includes(saved))renderQuality.value=saved
}catch{}
let framePlan
function applyDisplay(){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const plan=displayPlan(w,h,devicePixelRatio,renderQuality.value,!!document.fullscreenElement)
 if(framePlan&&Object.keys(plan).every(k=>plan[k]===framePlan[k]))return
 framePlan=plan
 view.size(plan.w,plan.h,plan)
 renderSize.textContent=plan.w+' × '+plan.h
 renderSize.title='场景采样 '+plan.w+' × '+plan.h+'　屏幕输出 '+plan.width+' × '+plan.height
 dirty=true
}
renderQuality.onchange=()=>{
 try{localStorage.setItem(displayKey,renderQuality.value)}catch{}
 applyDisplay()
}
function resize(){
 applyDisplay()
 if(bounds&&!tour.active())setCamera()
}
function mark(){
 const possible=selected!==ROOT
 $('#highlight').hidden=!possible
 $('#highlight').setAttribute('aria-pressed',String(highlighted))
 view.mark(possible&&highlighted?selected:null)
 dirty=true
}
$('#highlight').onclick=()=>{highlighted=!highlighted;mark()}
function renderViewport(fit=false){
 clearTimeout(paintTimer)
 if(lastWorld!==state.world){
  shown=state.world
  bounds=view.load(shown,true)
  lastWorld=state.world
 }
 applyLayers()
 mark()
 map.mount()
 if(fit)setCamera()
 else if(instrumentClip)adjustNear()
 const n=node(selected)
 const size=dimensions(state.world,selected,n.a).getSize(new Vector3())
 if(selected===ROOT){
  const plot=state.types.get('basin_plinth')[0].model.extent.getSize(new Vector3())
  size.x=plot.x;size.z=plot.z
 }
 $('#size').textContent=Number.isInteger(n.params.cell)?'2 × 2 m　·　4 m²':size.toArray().map(x=>x<.1?x.toFixed(3):x.toFixed(2)).join(' × ')+' m'
 const scale=lineage(selected).find(k=>node(k)?.id==='market_scale')
 const needle=scale&&node(scale+'.market_needle~1')
 if(needle)$('#size').append(document.createElement('br'),'秤盘估重　'+needle.params.load.toFixed(2)+' kg')
}
function goShot(i,clear=true){
 detail.open=false
 current=i
 if(clear){selected=ROOT;tight=false;clearFilter();$('#list').scrollTop=0}
 frame=ROOT;focus=false;cut=[6,19,20].includes(i);lower=i===20
 renderViewport(true)
 inspector()
 renderTree()
}
const shotShelves=[
 ['海巡站与灯塔','watch wdeck watchroom vhf patrol outlook beacon lens beaconview'],
 ['海岬与沙洲','whitecaps lookout optic guide trail flight apron yucca seagarden island reef cavern barnacles perch surf landing'],
 ['潮池与海底','tideline shallows crab urchin anemone mussels starfish flutes inletgrass nursery damsel below'],
 ['港口与岸线','westrow quaystrand sandbar suncoast keybay fruitplaza strand quayrain breakers pier boarding power rescue armor marina foredeck helm steer scopefish shipradio aft vest catch shoal fish end wall staff brake strawhat coin'],
 ['海岸餐厅','solana diner booth burger canna patina brunch pos ticketroll pinpad cooler bottles jukebox window45 kitchen galley dishes checks vending'],
 ['咖啡与唱片','bakery icing brewer dialbar crema grinding dose tamper tidal records vinyl mix turntable coffee crate'],
 ['影院与夜市','cinema tickets cashier foyer snack sodabar stalls premiere theater projector tacos cantina cabana umbrella taqueria tortilla tacodish'],
 ['生鲜市场','market produce fruits fruitbox orchard limes baskets scale needle till juice dairy pops pantrygoods roast grains'],
 ['旅馆与公寓','inn plaza walk lobby ledger suite linen upper ground lofts apartment albums bedding home reader pantry balcony doorway'],
 ['街景与植被','block street rainroof rainpaving puddles rainwalk avenuelook across junction fireplug cover lantern meter teak folio garden petals blooms canopy fronds bikes chain skateboard recycling alley'],
 ['车辆与汽修','car steering gearshift garage pickup trucknose trucklights truckcab truckpanel gauges truckradio stick truckbed baycan tailgate works roadkit reel quaytruck iced repairs repairtools fluids vice'],
 ['北街与湿地','wetedge reedwalk amber amberroom foamy field'],
 ['工地与球场','court hoop courtside digger cockpit tracks yard tools mixer spool scaffold rear']
]
const shotMenu=detail.querySelector('.shot-menu'),tabs=shotMenu.querySelector('nav'),choices=shotMenu.querySelector('section')
const shotButtons=new Map()
function cameraButton(i){
 const b=button(shotLabels[i]||shots[i][1],()=>{
  if(shots[i][0]==='goldensand')beachSun()
  goShot(i)
  if(location.hash!=='#'+shots[i][0])history.replaceState(null,'','#'+shots[i][0])
 })
 b.dataset.shot=i;b.title=shots[i][1]
 shotButtons.set(i,b)
 return b
}
for(let i of mainShots)$('#shots').append(cameraButton(i))
for(let [label,ids] of shotShelves){
 const row=document.createElement('section')
 for(let id of ids.split(' ')){
  const i=shots.findIndex(s=>s[0]===id)
  if(i<0||shotButtons.has(i))throw Error('Duplicate or invalid camera '+id)
  row.append(cameraButton(i))
 }
 const tab=button(label,()=>showShelf(tabs.children.length&&Array.from(tabs.children).indexOf(tab)))
 delete tab.dataset.shot
 tabs.append(tab);choices.append(row)
}
const tokens=text=>text.normalize('NFKC').toLowerCase().trim().split(/[\s/＞>·]+/u).filter(Boolean)
const shotSearch=shotMenu.querySelector('input'),shotTotal=shotMenu.querySelector('output')
const results=document.createElement('section')
results.className='shot-results';results.hidden=true
results.setAttribute('aria-label','机位搜索结果');shotMenu.append(results)
function showShelf(n){
 choices.scrollTop=0
 ;[...choices.children].forEach((el,i)=>{
  el.hidden=i!==n;tabs.children[i].setAttribute('aria-pressed',String(i===n))
 })
 for(const [i,b] of shotButtons)b.classList.toggle('on',!focus&&i===current)
}
if(shotButtons.size!==shots.length)throw Error('Unlisted camera')
showShelf(0)
const tabFor=id=>shotShelves.findIndex(([,keys])=>keys.split(' ').includes(id))
const cameraIndex=shots.map(([id,name],i)=>{
 const tab=tabFor(id),group=tab<0?'常用视角':shotShelves[tab][0]
 const alt=['pickup','gauges','stick','baycan','tailgate','works','roadkit','reel','quaytruck','iced'].includes(id)||id.startsWith('truck')?'皮卡 pickup':
  ['brewer','crema','dose','grinding','dialbar','tamper'].includes(id)?'咖啡':
  ['anemone','starfish','below','mussels','urchin','damsel','crab','nursery'].includes(id)?'水下 海底':''
 return {i,group,text:(id+' '+name+' '+group+' '+alt+' '+(shotLabels[i]||'')).toLowerCase()}
})
function filterShots(){
 const parts=tokens(shotSearch.value),active=parts.length>0
 tabs.hidden=choices.hidden=active;results.hidden=!active
 results.replaceChildren();results.scrollTop=0
 if(!active){shotTotal.textContent=shots.length+' 个机位';return}
 const hits=cameraIndex.filter(x=>parts.every(w=>x.text.includes(w)))
 shotTotal.textContent=hits.length+' / '+shots.length
 for(const item of hits){
  const source=shotButtons.get(item.i)
  const row=button(source.textContent,()=>source.click())
  const label=document.createElement('small');label.textContent=item.group;row.append(label)
  row.classList.toggle('on',item.i===current&&!focus)
  results.append(row)
 }
 if(!hits.length)results.textContent='没有匹配的机位，试试「灯塔」或「水下」。'
}
shotSearch.addEventListener('input',filterShots)
shotSearch.addEventListener('keydown',e=>{
 if(e.isComposing)return
 if(e.key==='Escape'){
  e.stopPropagation();e.preventDefault()
  if(shotSearch.value){shotSearch.value='';filterShots()}
  else{detail.open=false;detail.querySelector('summary').focus()}
 }
 if(!results.hidden&&results.firstElementChild){
  if(e.key==='Enter'){e.preventDefault();results.firstElementChild.click()}
  if(e.key==='ArrowDown'){e.preventDefault();results.firstElementChild.focus()}
 }
})
detail.addEventListener('toggle',()=>{
 if(!detail.open)return
 shotSearch.value='';filterShots()
 const n=tabFor(shots[current]?.[0])
 if(n>=0){
  showShelf(n)
  for(const el of [tabs.children[n],shotButtons.get(current)])el?.scrollIntoView({block:'nearest'})
 }
})
$('#shots').append(detail)
$('#cut').onclick=()=>{
 if(focus){
  cut=!cut;lower=false;applyLayers();return
 }
 if(!cut||current===19||current===20){
  goShot(cut?13:[13,14,15].includes(current)?19:6)
  return
 }
 goShot(0)
}
$('#level').onclick=()=>{
 if(!focus&&[19,20].includes(current)){goShot(lower?19:20);return}
 lower=!lower;applyLayers();setCamera()
}
$('#reset').onclick=()=>setCamera()
connectSky($('#sky'),view,()=>{dirty=true})
// The beach preset has its own sunny opening. Keep manual lighting changes
// when switching between close-ups, including while it is raining.
function beachSun(){
 $('#sky').value='noon'
 $('#sky').onchange()
 weather=0;$('#rain').textContent='停雨';dirty=true
}
if(['#quaystrand','#goldensand','#westrow','#sandbar','#fruitplaza','#suncoast','#keybay','#westbay'].includes(location.hash)){
 if($('#sky').value==='noon'){weather=0;$('#rain').textContent='停雨'}
 else if(!new URLSearchParams(location.search).has('sky')&&location.hash!=='#westbay')beachSun()
}
$('#rain').onclick=()=>{weather=weather===1?1.75:weather?0:1;$('#rain').textContent=weather===1?'细雨':weather?'大雨':'停雨';dirty=true}
$('#panels').onclick=()=>{
 const hide=document.body.classList.toggle('minimal')
 $('#panels').textContent=hide?'展开面板':'收起面板'
 $('#panels').setAttribute('aria-expanded',String(!hide))
 const w=canvas.clientWidth,h=canvas.clientHeight
 camera.setViewOffset(w,h,($('article').offsetWidth-$('aside').offsetWidth)/2,focus?-6:0,w,h)
 dirty=true
}
cameraCard({view,canvas,button:$('#still'),notify:showNotice,invalidate:()=>dirty=true,enabled:()=>!tour.active()})
$('#fs').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()


const expanded=new Set(),preferred=new Map(),pictures=new Map()
const openSections=new Set(['buildings'])
const sectionOf=id=>sectionFor(state.directory.paths.get(id)?.[1])
const map=mapUI({$,walkStrips,button,view,get:()=>({state,selected,edits}),choose,dirty:()=>{dirty=true},plan:()=>goShot(6),save:saveJSON,
 begin(){
  placements.cancel()
  if(selected===ROOT)return
  selected=frame=ROOT;focus=false;tight=false
  clearFilter();mark();inspector();renderTree()
 },
 blocked:()=>tour.active()||placements.active()||!!document.querySelector('dialog[open]'),
 applyRegion(next,count){
  commit(next)
  showNotice('已修改 '+count+' 格　·　可一次撤销')
 },
 group(id){if(state.types.has(id))select(state.directory.target(id,selected,preferred.get(id)))},
 finish(material){
  const next=replaceFinish(state,edits,selected,material)
  if(next===edits)return
  commit(next)
  showNotice(cellTag(node(selected).params.cell)+' · '+catalog[node(selected).id].name+'　可撤销')
 }
})
const placements=placementUI({$,button,canvas,view,get:()=>({state,selected,edits}),mark:()=>{mark();map.mount()},commit,select:key=>select(key),plan:()=>goShot(6,false),notice:showNotice,dirty:()=>{dirty=true}})
// Changing the edit target is explicit. Camera presets and clicks never
// change the active tool. Picking a tile in asset mode only inspects it.
const isCell=k=>!!node(k)?.id.startsWith('tile_')
const terrainRoots=new Set(['boulevard_base','harbor_water','basin_plinth'])
const isGround=k=>isCell(k)||terrainRoots.has(node(k)?.id)
const editable=k=>map.open()?isCell(k):!isGround(k)
function viewHint(){
 const cell=isCell(selected),ground=map.open()
 $('.tip').textContent=ground?'单击选格 · 双击聚焦 · 方向键换格 · Shift 框选':
  cell?'地块只读 · 点击物件编辑 · Esc 取消':
  (indoor?'拖动环视 · 滚轮调焦':'拖动旋转 · 滚轮缩放')+'　单击聚焦 · 双击特写 · Esc 取消'
 $('#mode').textContent=cell?(ground?'地块编辑 · ':'地块只读 · ')+cellTag(node(selected).params.cell):
  !focus?'整景 · '+shots[current][1]:tight?'单件特写':frame===selected?'场景聚焦':'组合取景'
}
function setEditor(ground){
 if(map.open()===ground)return
 placements.cancel();sounding.close()
 if(ground&&!isCell(selected))selected=frame=ROOT
 map.toggle(ground)
 if(ground&&selected===ROOT){goShot(6);return}
 if(isCell(selected)){highlighted=true;mark()}
 renderTree(!ground);inspector()
}
$('#terrainTab').onclick=$('#editCell').onclick=()=>setEditor(true)
$('#assetsTab').onclick=()=>setEditor(false)
let leafLevel=100
try{leafLevel=Number(localStorage.getItem('palm-bay.foliage'))||100}catch{}
function setFoliage(level,persist=false){
 leafLevel=Math.max(65,Math.min(145,level))
 $('#leafLight').value=leafLevel
 $('#leafReadout').value=leafLevel+'%'
 $('#leafLight').style.setProperty('--progress',(leafLevel-65)/.8+'%')
 $('#lightReset').disabled=leafLevel===100
 view.foliage(leafLevel/100);dirty=true
 if(persist)try{localStorage.setItem('palm-bay.foliage',String(leafLevel))}catch{}
}
setFoliage(leafLevel)
$('#leafLight').oninput=e=>setFoliage(+e.target.value,true)
$('#lightReset').onclick=()=>setFoliage(100,true)
const priority=['solana_diner','tidal_records','palm_inn','bay_site','coral_cinema','bay_market','sunset_fair','surf_lofts','bay_service','palm_court','palm_marina','watch_station','wild_cape','bay_turnaround','sand_key','skerry_chain','harbor_water','quay_parking','tide_walk','cycle_stop','bloom_trough','sea_grape','feather_palm','press_box','soda_vendor','coast_convertible','diner_booth','diner_table','diner_banquette','diner_meal','diner_burger','diner_shake','diner_condiments','record_listener','record_table','inn_upper','compact_excavator','site_bench']
const rank=id=>priority.includes(id)?priority.indexOf(id):state.directory.children.has(id)?40:50
for(const family of new Set(library.filter(p=>p.id!=='palm_bay').map(p=>p.family)))$('#family').add(new Option(family,family))
$('#family').add(new Option('仅已修改','@edited'))
$('#search').title='可组合搜索，例如「皮卡 方向盘」或「餐厅 纸巾盒」'
$('#search').addEventListener('keydown',e=>{
 if(e.isComposing)return
 if(e.key==='Escape'&&filtering()){
  e.preventDefault();e.stopPropagation();clearFilter();renderTree(true)
 }
 if(e.key==='Enter'){
  const result=$('#list button[data-hit="true"]')
  if(result){e.preventDefault();result.click()}
 }
})
function filtering(){return !!$('#search').value.trim()||!!$('#family').selectedIndex}
function clearFilter(){$('#search').value='';$('#family').selectedIndex=0}
function revealPath(){
 for(const k of lineage(selected).slice(1))preferred.set(node(k).id,k)
 const {paths,children}=state.directory
 const section=sectionOf(node(selected).id)
 if(!openSections.has(section)){openSections.clear();openSections.add(section)}
 for(const id of paths.get(node(selected).id))if(children.has(id)&&id!==state.directory.root)expanded.add(id)
}
function renderTree(reveal=false){
 const list=$('#list'),scroll=list.scrollTop,filter=filtering()
 const words=tokens($('#search').value)
 const {matches,included,subsets}=filter?matchingInstances(state,words,$('#family').selectedIndex?$('#family').value:'',edits):{}
 const dir=state.directory
 const total=state.types.size-1
 $('#count').textContent=map.open()?state.tiles.length+' 格':filter?matches.size+' / '+total:total+' 种'
 $('#root').classList.toggle('chosen',selected===ROOT)
 $('#root').classList.toggle('edited',state.changed.has(ROOT))
 $('#collapse').textContent=filter?'清空筛选':expanded.size||openSections.size?'收起全部':'展开全部'
 let selectedRow
 list.replaceChildren()
 function rows(root,host,subset=null){
  const groups=[...(subset||dir.children.get(root))].sort((a,b)=>rank(a)-rank(b))
  for(const id of groups){
   if(filter&&!included.has(id))continue
   const subset=subsets?.get(id),items=subset||state.types.get(id),p=catalog[id],chosen=id===node(selected).id&&(!subset||items.includes(node(selected)))
   const key=dir.target(id,selected,preferred.get(id),subset)
   const ordinal=k=>subset?items.indexOf(node(k))+1:node(k).globalOrdinal
   const folder=dir.children.has(id),open=folder&&(filter||expanded.has(id))
   const row=document.createElement('div')
   row.className='branch'+(chosen?' chosen':'')+(folder?' folder':'')+(open?' unfolded':'')
   const toggle=button(folder?'›':'',()=>{
    if(filter){
     clearFilter();openSections.clear();openSections.add(sectionOf(id))
     for(const k of dir.paths.get(id).slice(1,-1))expanded.add(k)
    }
    if(open)expanded.delete(id);else expanded.add(id)
    renderTree()
   })
   toggle.className='fold'
   if(folder){
    toggle.setAttribute('aria-label',(open?'收起':'展开')+p.name)
    toggle.setAttribute('aria-expanded',String(open))
   }else{toggle.disabled=true;toggle.setAttribute('aria-hidden','true')}
   const b=button('',()=>select(key,key,false,true),p.name)
   b.className='asset';b.dataset.asset=id
   if(filter&&matches.has(id))b.dataset.hit='true'
   const edited=dir.edited.has(id)
   b.classList.toggle('edited',edited)
   b.title=p.name+(items.length>1?' · 点击切换至 '+ordinal(key)+' / '+items.length:'')+(subset?' · 匹配 '+items.length+' 件，共 '+state.types.get(id).length+' 件':'')+(edited?' · 含修改':'')
   if(chosen){b.setAttribute('aria-current','true');selectedRow=row}
   const imageKey=id
   let im=pictures.get(imageKey)
   if(!im){im=document.createElement('img');im.alt='';im.loading='lazy';im.onerror=()=>{im.style.opacity='0'};im.src='thumbs/'+p.id+'.png';pictures.set(imageKey,im)}
   const label=document.createElement('span')
   label.textContent=p.name;b.append(im,label)
   if(items.length>1){
    const count=document.createElement('small')
    count.textContent=chosen?ordinal(selected)+'/'+items.length:'×'+items.length
    b.append(count)
   }
   row.append(toggle,b);host.append(row)
   if(open){
    const box=document.createElement('div');box.className='kids';host.append(box)
    rows(id,box)
   }
  }
 }
 if(filter){
  rows(dir.root,list)
 }else if(!map.open()){
  const roots=dir.children.get(dir.root)
  const descendants=id=>1+(dir.children.get(id)||[]).reduce((sum,sub)=>sum+descendants(sub),0)
  for(const [group,title,icon] of sections){
   const items=roots.filter(id=>sectionFor(id)===group)
   if(!items.length)continue
   const open=openSections.has(group)
   const wrap=document.createElement('div'),head=button('',()=>{
    if(open)openSections.delete(group)
    else{openSections.clear();openSections.add(group)}
    renderTree()
    const active=document.getElementById('group-'+group)
    if(active?.getBoundingClientRect().top<list.getBoundingClientRect().top)list.scrollTop-=list.getBoundingClientRect().top-active.getBoundingClientRect().top
   },title)
   wrap.className='sectionGroup'
   head.id='group-'+group;head.className='sectionHead'
   head.setAttribute('aria-expanded',String(open))
   head.classList.toggle('contains',selected!==ROOT&&sectionOf(node(selected).id)===group)
   head.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icon+'"/></svg><strong>'+title+'</strong><small>'+items.reduce((sum,id)=>sum+descendants(id),0)+'</small><b>›</b>'
   if(items.some(id=>dir.edited.has(id)))head.classList.add('edited')
   wrap.append(head);list.append(wrap)
   if(open){
    const kids=document.createElement('div');kids.className='groupRows';wrap.append(kids)
    rows(dir.root,kids,items)
   }
  }
 }
 if(filter&&!matches.size)list.textContent=$('#family').value==='@edited'?'没有符合条件的已修改实例':'没有匹配的资产'
 list.scrollTop=scroll
 if(reveal&&selectedRow){
  const y=selectedRow.getBoundingClientRect().top-list.getBoundingClientRect().top
  const h=selectedRow.offsetHeight+2
  const wanted=Math.min(4,dir.children.get(node(selected).id)?.length||0)*h
  if(y<0||y+h+wanted>list.clientHeight)list.scrollTop+=y-Math.max(0,Math.min(1.8*h,list.clientHeight-h-wanted))
 }
}
$('#collapse').onclick=()=>{
 if(filtering())clearFilter()
 else if(expanded.size||openSections.size){expanded.clear();openSections.clear()}
 else {for(const [group] of sections)openSections.add(group);for(const id of state.directory.children.keys())if(id!==state.directory.root)expanded.add(id)}
 renderTree()
}
$('#root').onclick=()=>goShot(0,true)
$('#family').onchange=$('#search').oninput=()=>{$('#list').scrollTop=0;renderTree()}
function select(key,container=key,close=false,keepFilter=false,stay=false){
 if(map.open()&&!isCell(key)){showNotice('请切换到资产编辑后选择模型');return}
 if(isCell(key)&&(!map.open()||stay)){
  selected=key;frame=ROOT;tight=focus=false;highlighted=true
  revealPath();renderViewport();inspector();renderTree()
  return
 }
 if(!keepFilter)clearFilter()
 selected=key;frame=container;focus=true;tight=close
 highlighted=true
 cut=false;lower=false
 revealPath()
 renderViewport(true)
 inspector()
 renderTree(!keepFilter)
}
function choose(key){
 if(key===ROOT){goShot(0);return}
 select(key)
}
function switchCopy(from,to){
 const key=state.switchBranch(selected,from,to)
 const container=focus&&inside(frame,from)?state.switchBranch(frame,from,to):frame
 select(key,container===ROOT||!inside(key,container)?key:container,tight,true)
}
function viewBar(){
 const crumb=$('#crumb')
 crumb.replaceChildren()
 const path=lineage(selected)
 for(const k of path){
  if(map.open()&&k!==ROOT&&k!==selected)continue
  if(k!==ROOT){
   const sep=document.createElement('b');sep.textContent='›';crumb.append(sep)
  }
  const b=button(k===ROOT?'街区':titleOf(k),()=>choose(k))
  b.title=k===ROOT?'返回全景':titleOf(k)
  b.setAttribute('aria-label','查看'+titleOf(k))
  crumb.append(b)
 }
 $('#views').hidden=selected===ROOT||isCell(selected)&&!map.open()
 $('#context').textContent=node(selected).id.startsWith('tile_')?'区域取景':parent(selected)===ROOT?'街区全景':'组合取景'
 $('#context').classList.toggle('on',frame!==selected)
 $('#locate').classList.toggle('on',focus&&frame===selected&&!tight)
 $('#solo').classList.toggle('on',tight)
}
$('#context').onclick=()=>{
 const k=parent(selected)
 if(k===ROOT)goShot(0,false)
 else select(selected,k,false,true)
}
$('#solo').onclick=()=>select(selected,selected,true,true)
$('#locate').onclick=()=>select(selected,selected,false,true)
let down
canvas.addEventListener('pointerdown',e=>down={x:e.clientX,y:e.clientY})
canvas.addEventListener('click',e=>{
 if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>4||e.button!==0)return
 if(e.detail===2&&selected!==ROOT){
  if(!isCell(selected)||map.open())select(selected,selected,true,true)
  return
 }
 const rect=canvas.getBoundingClientRect()
 const key=view.pick((e.clientX-rect.left)/rect.width*2-1,1-2*(e.clientY-rect.top)/rect.height,map.open())
 if(!key||!node(key))return
 select(key,key,false,isCell(key),true)
})


// History snapshots share untouched instance records. Each slider drag is one undo step.
const undo=[],redo=[]
function toggleChanges(open){
 const panel=$('#change-list')
 $('#saved').setAttribute('aria-expanded',String(open))
 panel.hidden=!open
 if(!open)return
 const h=document.createElement('h3')
 h.textContent='已修改的实例'
 const owned=Object.keys(edits).filter(key=>editable(key))
 if(owned.length)h.append(button(map.open()?'重置所有地块':'重置所有资产',()=>{
  toggleChanges(false)
  const rest={...edits};for(const key of owned)delete rest[key]
  commit(rest);showNotice('已重置当前模式的修改 · 可撤销')
 }))
 panel.replaceChildren(h)
 for(const key of Object.keys(edits).reverse()){
  let target=key
  while(!node(target))target=parent(target)
  const b=button('',()=>{
   toggleChanges(false)
   if(target===ROOT){goShot(0,true);return}
   choose(target)
  })
  const title=document.createElement('strong'),path=document.createElement('span'),values=document.createElement('small')
  title.textContent=titleOf(target)
  path.textContent=lineage(target).slice(1,-1).map(titleOf).join('  ›  ')
  values.textContent=target!==key?'该件暂未生成，点击查看上级组合':catalog[node(key).id].controls.filter(c=>edits[key][c.key]!=null).map(c=>c.label+' '+edits[key][c.key]).join(' · ')
  if(edits[key].material&&target===key)values.textContent='换材 · '+catalog[node(key).id].name+(values.textContent?' · '+values.textContent:'')
  if(edits[key].pose&&target===key)values.textContent=(isAdded(key)?'新增':'移动')+' · '+node(key).x.toFixed(2)+' / '+node(key).z.toFixed(2)+(values.textContent?' · '+values.textContent:'')
  if(map.open()&&!isCell(target)){b.disabled=true;b.title='请切换到资产编辑后查看'}
  b.append(title,path,values)
  panel.append(b)
 }
}
$('#saved').onclick=()=>toggleChanges($('#change-list').hidden)
document.addEventListener('pointerdown',e=>{if(!$('#changes').contains(e.target))toggleChanges(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')toggleChanges(false)})
function saved(){
 const count=Object.keys(edits).length
 $('#saved').disabled=!count
 if(!$('#change-list').hidden)toggleChanges(!!count)
 $('#saved').textContent=(storageOK?'已存本机':'仅本次会话')+(count?' · 已改 '+count+' 件':'')
 $('#saved').classList.toggle('warn',!storageOK)
 $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length
 $('#restore').disabled=!editable(selected)||!Object.keys(edits[selected]||{}).some(k=>k!=='pose')
 $('#state').textContent=edits[selected]?'已修改':state.changed.has(selected)?'子件已改':'默认'
 $('#state').classList.toggle('changed',state.changed.has(selected))
 const total=Array.from(groupOf(selected)?.values()||[]).reduce((sum,items)=>sum+items.length,0)
 $('#stats').textContent=selected===ROOT?state.types.size-1+' 种资产 · '+(state.world.length-1)+' 个实例':total?groupOf(selected).size+' 类子件 · '+total+' 件':state.types.get(node(selected).id).length+' 个同类实例'
}
function commit(next,record=true,drag=false){
 placements.cancel()
 const revised=compose(cache,next)
 if(record){
  undo.push(edits)
  if(undo.length>100)undo.shift()
  redo.length=0
 }
 edits=next
 try{localStorage.setItem(storeName,serialize(edits));storageOK=true}catch{storageOK=false}
 state=revised
 while(!node(selected))selected=parent(selected)
 const lostFrame=!node(frame)||!inside(selected,frame)
 if(lostFrame){frame=selected;focus=false;cut=lower=false;drag=false}

 clearTimeout(paintTimer)
 if(drag){
  saved()
  paintTimer=setTimeout(()=>{renderViewport();renderTree();copySelectors()},110)
 }else{
  renderViewport(lostFrame)
  inspector(false)
  renderTree()
 }
}
function historyStep(source,dest){
 if(!source.length)return
 dest.push(edits)
 commit(source.pop(),false)
}
$('#undo').onclick=()=>historyStep(undo,redo)
$('#redo').onclick=()=>historyStep(redo,undo)
document.addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||['search','number'].includes(e.target.type))return
 const k=e.key.toLowerCase()
 if(k!=='z'&&k!=='y')return
 e.preventDefault()
 $(k==='y'||e.shiftKey?'#redo':'#undo').click()
})
$('#restore').onclick=()=>{
 if(!editable(selected))return
 const next={...edits}
 if(edits[selected]?.pose)next[selected]={pose:edits[selected].pose}
 else delete next[selected]
 commit(next)
}
function saveJSON(name,data){
 const a=document.createElement('a')
 const url=URL.createObjectURL(new Blob([data],{type:'application/json'}))
 a.href=url;a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(url),5000)
}
$('#export').onclick=()=>saveJSON('palm-bay-edits.json',serialize(edits))
$('#import').onclick=()=>$('#open').click()
$('#open').onchange=async e=>{
 const file=e.target.files[0]
 e.target.value=''
 if(!file)return
 try{
  const {readBlueprint}=await import('./plot-glb.js')
  const plan=await readBlueprint(file)
  if(plan.schema==='square-plot/1')throw Error('自由蓝图请在地块搭建台导入')
  if(plan.schema==='palm-bay.branch/1'){
   if(!editable(plan.key))throw Error(map.open()?'请在资产编辑中导入模型':'请在地块编辑中导入地块')
   const next=recoverBranch(state,edits,plan)
   commit(next)
   if(map.ranging())$('#rangeClose').click()
   if(node(plan.key))select(plan.key)
   showNotice('已恢复该实例和子件 · 可撤销')
   return
  }
  commit(deserialize(JSON.stringify(plan)))
  showNotice('已载入方案 · 可撤销')
 }catch(err){showNotice(err.message?.slice(0,100)||'蓝图读取失败')}
}
// The sandbox keeps its own draft. The active camera, selected model and undo
// history in the district stay live while a new square plot is being composed.
const bench=$('#workbench')
let resumeSound=false
function openSheet(atlas=false){
 if(bench.open)return
 const iframe=document.createElement('iframe')
 iframe.title=atlas?'资产图谱':'地块搭建台'
 bench.setAttribute('aria-label',iframe.title)
 const doc=window.resources?.[atlas?'atlas':'bench']
 if(doc)iframe.srcdoc=doc
 else iframe.src=atlas?'./atlas.html':'./plot-demo.html?v=34'
 bench.replaceChildren(iframe);bench.showModal()
 resumeSound=ambience?.ctx.state==='running'
 if(resumeSound)ambience.ctx.suspend()
}
$('#startPlot').onclick=()=>openSheet()
$('#atlas').onclick=()=>openSheet(true)
window.addEventListener('message',e=>{
 if(!bench.open||e.source!==bench.firstElementChild?.contentWindow)return
 if(e.data==='palm-bay:close-workbench'){bench.close();return}
 if(bench.firstElementChild.title!=='资产图谱')return
 const {type,id,copy}=e.data??{}
 if(type==='bay:atlas-ready'){
  const item=node(selected)
  const counts=Object.fromEntries([...state.types].filter(([key])=>key!=='palm_bay').map(([key,list])=>[key,list.length]))
  e.source.postMessage({type:'bay:atlas-init',counts,id:item.id,copy:state.types.get(item.id).findIndex(n=>n.key===selected)},e.origin==='null'?'*':e.origin)
 }else if(type==='bay:locate'&&id!=='palm_bay'&&state.types.has(id)&&Number.isSafeInteger(copy)){
  const target=state.types.get(id)[copy]
  if(!target)return
  bench.close();placements.cancel();tour.stop()
   choose(target.key)
 }
})
bench.onclose=()=>{
 bench.replaceChildren()
 if(resumeSound)ambience?.ctx.resume()
 resumeSound=false;dirty=true
}
$('#glb').onclick=async()=>{
 const nodeKey=selected,q=node(nodeKey),all=nodeKey===ROOT
 const el=$('#glb')
 el.disabled=true;el.textContent='正在构建几何…'
 try{
  const data=state.local(nodeKey),plan=all?JSON.parse(serializePlot(state,edits)):branchPlan(state,edits,nodeKey)
  const {plotGLB}=await import('./plot-glb.js')
  const bytes=await plotGLB(data,{name:catalog[q.id].name,blueprint:plan})
  const a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}))
  a.href=url;a.download=q.id+(all?'':q.params.cell!==undefined?'-'+cellTag(q.params.cell):'-'+padded(q.globalOrdinal))+'.glb'
  a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
  showNotice('已生成 GLB 静态模型　'+(bytes.byteLength/1048576).toFixed(2)+' MB')
 }catch(e){showNotice('生成失败 · '+e.message)}
 finally{el.disabled=false;el.textContent=selected===ROOT?'导出整景 GLB':'导出当前实例 GLB'}
}
function copySelectors(){
 const host=$('#instances')
 host.replaceChildren()
 for(const key of lineage(selected).slice(1)){
  const all=state.types.get(node(key).id),global=key===selected,items=global?all:state.siblings(key)
  if(items.length<2)continue
  const i=(global?node(key).globalOrdinal:node(key).ordinal)-1,label=nameOf(key),row=document.createElement('div')
  row.className='copy'
  const name=document.createElement('span')
  name.textContent=label;name.title=label+(global?' · 整景轮换':' · 组合内轮换')
  const controls=document.createElement('div')
  controls.className='stepper'
  const prev=button('‹', ()=>switchCopy(key,items[(i+items.length-1)%items.length].key),'上一个'+label)
  const next=button('›', ()=>switchCopy(key,items[(i+1)%items.length].key),'下一个'+label)
  const list=document.createElement('select')
  list.setAttribute('aria-label',label+'实例')
  const tiles=node(key).id.startsWith('tile_')
  if(tiles){
   const pick=document.createElement('input'),total=document.createElement('small')
   pick.type='number';pick.min=1;pick.max=items.length;pick.value=i+1;pick.title='按同材质地块序号跳转'
   pick.setAttribute('aria-label',label+'实例序号')
   total.textContent='/ '+items.length
   pick.onchange=()=>{
    if(!pick.value||!pick.checkValidity())pick.value=i+1
    else switchCopy(key,items[+pick.value-1].key)
   }
   pick.onkeydown=e=>{if(e.key==='Enter')pick.blur()}
   controls.append(prev,pick,total,next);row.append(name,controls);host.append(row)
   continue
  }
  const subset=items
  for(const n of subset){
   const opt=new Option(padded(global?n.globalOrdinal:n.ordinal)+' / '+padded(items.length)+(state.changed.has(n.key)?' •':''),n.key)
   list.add(opt)
  }
  list.value=key
  list.onchange=()=>switchCopy(key,list.value)
  controls.append(prev,list,next);row.append(name,controls);host.append(row)
 }
 $('#copies').hidden=!host.childElementCount||isCell(selected)&&!map.open()
}
function inspector(top=true){
 const n=node(selected),id=n.id,p=catalog[id],root=selected===ROOT
 const canEdit=editable(selected),cell=isCell(selected)
 $('#lightPanel').hidden=!root||map.open()
 $('#modelControls').hidden=!canEdit
 $('#editCell').hidden=!cell||map.open()
 $('#kind').textContent=p.family+(root?'':groupOf(selected)?'  /  组合':'  /  单件')
 $('.intro h1').textContent=titleOf(selected)
 $('#tag').textContent=id
 $('#zip').href='packs/'+id+'.zip?v=34';$('#zip').download=id+'.zip'
 $('#download').hidden=root
 if(!$('#glb').disabled)$('#glb').textContent=root?'导出整景 GLB':'导出当前实例 GLB'
 $('#controlTitle').textContent=cell?'地块参数':'模型参数'
 $('#restore').textContent=root?'重置整景参数':cell?'重置本格':'重置本件'
 $('#scope').textContent=root?'每种资产只列一次。重复点击带 × 数量的条目，依次定位每个实例。':groupOf(selected)?'只调整当前组合。已单独修改的子件参数会保留。':'仅修改所选实例，同类物件不变。'
 if(id.startsWith('tile_'))$('#scope').textContent='只修改本格参数。相邻地块共享边缘，建筑地基保持水平。'
 if(root)$('#scope').textContent=map.open()?'在图上选格，或点击场景中的地面。方向键可以逐格移动。':'展开分组查看模型，重复点击带 × 的条目可依次切换实例。'
 if(!canEdit&&!root){
  $('#kind').textContent=cell?'地块 · 只读':'地形组合 · 只读'
  $('#scope').textContent=cell?'当前仅高亮地块。切换到地块编辑，可修改这格的材质和高差。':'此组合按方格编辑。请切换到地块编辑并选择具体地块。'
 }
 map.mount();viewBar();copySelectors();saved()
 if(map.open()||!canEdit)$('#posePanel').hidden=true
 else placements.mount()
 viewHint()
 const fields=$('#params')
 fields.replaceChildren()
 if(top)$('.inspector').scrollTop=0
 if(!canEdit)return
 for(const c of p.controls){
  if(n.bound?.includes(c.key))continue
  if(id.startsWith('tile_')&&['waves','clarity','tone'].includes(c.key)&&!touchesWaves(n))continue
  const field=document.createElement('div'),label=document.createElement('label')
  const r=document.createElement('input'),num=document.createElement('input')
  field.className='field'
  label.textContent=c.label;label.htmlFor='param-'+c.key
  const ticks=(n.params[c.key]-c.min)/c.step
  const step=Math.abs(ticks-Math.round(ticks))<1e-6?c.step:Math.min(10**-Math.min(6,String(n.params[c.key]).split('.')[1]?.length||4),c.step)
  Object.assign(r,{type:'range',min:c.min,max:c.max,step,id:label.htmlFor})
  Object.assign(num,{type:'number',min:c.min,max:c.max,step,className:'number'})
  r.setAttribute('aria-label',c.label);num.setAttribute('aria-label',c.label+'数值')
  function sync(){
   const value=node(selected).params[c.key]
   num.value=+value.toFixed(6);r.value=value
   num.title=String(value)
   r.style.setProperty('--progress',(value-c.min)*100/(c.max-c.min)+'%')
   field.classList.toggle('modified',edits[selected]?.[c.key]!=null)
  }
  let dragging=false
  function change(value){
   if(n.key!==selected||!editable(selected))return
   const values={...edits[selected]}
   if(Math.abs(value-node(selected).inherited[c.key])<5.01e-7)delete values[c.key]
   else values[c.key]=value
   const next={...edits}
   if(Object.keys(values).length)next[selected]=values
   else delete next[selected]
   commit(next,!dragging,true)
   sync()
  }
  sync()
  r.oninput=()=>{change(+r.value);dragging=true}
  r.onchange=r.onblur=()=>{dragging=false}
  num.onchange=()=>{
   if(num.value===''||!Number.isFinite(+num.value)){sync();return}
   r.value=num.value
   if(+r.value!==node(selected).params[c.key])change(+r.value)
   else sync()
  }
  num.onkeydown=e=>{if(e.key==='Enter')num.blur()}
  field.append(label,num);fields.append(field,r)
 }
 if(top)$('.inspector').scrollTop=0
}
import {makeSound} from './soundscape.js'
let ambience=null,audioWanted=null,playingSound=false
const startSound=()=>ambience??=makeSound($('#sound'),()=>({indoors:tour.active()?tour.indoors():indoor||sheltered,weather,wind:windEnabled}))
const audio={
 channel:startSound,
 start(){
  playingSound=true
  if(audioWanted!==false&&navigator.userActivation?.isActive)startSound().set(true).then(()=>dirty=true)
 },
 finish(){playingSound=false;if(audioWanted!==true)ambience?.set(false)},
 enabled:()=>!!ambience?.enabled(),
 cue:(...args)=>ambience?.cue(...args),
 toggle(){
  audioWanted=!ambience?.enabled()
  startSound().set(audioWanted).then(()=>{dirty=true;const e=$('#playAudio');if(e)e.textContent=audioWanted?'原声开　V':'开启原声　V'})
 }
}
$('#sound').onclick=audio.toggle
function audioGesture(e){
 if(playingSound&&audioWanted!==false&&!ambience?.enabled()&&e.isTrusted&&!['Escape','KeyV'].includes(e.code)&&e.target.id!=='playAudio')audio.start()
}
addEventListener('keydown',audioGesture,true)
addEventListener('pointerdown',audioGesture,true)
// Starting from the title uses North Street. Editor previews keep the selected shot.
let startingAtCrossing=false,fromTitle=false,changingView=false
const gate=$('#bayGate')
const tour=walker({audio,button:$('#walk'),playButton:$('#play'),canvas,view,orbit,invalidate:()=>dirty=true,
 initial(){
  const grid=survey,n=node(selected),{x,z}=camera.position
  let home={x:12.59,z:6.25,yaw:-101.72,pitch:-5}
  if(n?.id.startsWith('tile_')){
   const tx=n.x,tz=n.z
   home={x:tx,z:tz,yaw:Math.atan2(1-tx,6.5-tz)*180/Math.PI,pitch:-19}
  }else if(x>grid.x&&x<grid.x+2*grid.width&&z>grid.z&&z<grid.z+2*grid.rows&&(indoor||camera.position.y<7.34)){
   const footing=walkSurface(state.world,state.height,grid.sea)(x,z,camera.position.y-(indoor?.91:1.42))
   const eye=camera.position.y-footing.y
   const target=orbit.target,dist=target.distanceTo(camera.position)
   home={x,z,deckY:footing.y,yaw:Math.atan2(target.x-x,target.z-z)*180/Math.PI,pitch:Math.asin((target.y-camera.position.y)/Math.max(.0001,dist))*180/Math.PI,eye:Math.min(6.5,Math.max(.42,eye))}
  }
  const byShot={goldensand:'strand',westrow:'strand',quaystrand:'strand',sandbar:'strand',suncoast:'strand',keybay:'strand',fruitplaza:'north_roast',westbay:'strand',strand:'strand',tacos:'sunset_fair',north:'north_roast',amber:'north_roast',amberroom:'north_roast',foamy:'north_surf',field:'north_depot',wetedge:'marsh_reserve',marsh:'marsh_reserve',reedwalk:'marsh_reserve',
   court:'palm_court',hoop:'palm_court',courtside:'palm_court',marina:'palm_marina',harbor:'palm_marina',pier:'palm_marina',
   diner:'solana_diner',suite:'palm_inn',plaza:'palm_inn',foyer:'coral_cinema',stalls:'coral_cinema',produce:'bay_market',apartment:'surf_lofts',balcony:'surf_lofts',vinyl:'tidal_records',tidal:'tidal_records',records:'tidal_records',watch:'watch_room',beacon:'port_beacon',inn:'palm_inn',lobby:'palm_inn',lofts:'surf_lofts',garage:'service_garage',market:'bay_market',cinema:'coral_cinema'}
  const destination=lineage(selected).map(k=>node(k)?.id).find(id=>Object.values(byShot).includes(id))||byShot[shots[current][0]]
  const arrival=selected===ROOT?({
   goldensand:{x:-59.72,z:-7.56,yaw:124,pitch:-3},
   westrow:{x:-44.37,z:-41.53,yaw:67,pitch:4},
   quaystrand:{x:-41.35,z:28.29,yaw:85,pitch:-4},
   sandbar:{x:-41.35,z:28.29,yaw:85,pitch:-4},
   fruitplaza:{x:-12.18,z:-51.61,yaw:166,pitch:-7}
  })[shots[current][0]]:null
  const start=startingAtCrossing?{x:-18.75,z:-41.12,yaw:0,pitch:-.18}:null
  return {destination:start?undefined:destination,arrival:start??arrival,origin:[grid.x,grid.z],columns:grid.width,rows:grid.rows,sea:grid.sea,height:state.height,home:start??home,nodes:state.world}
 },
 begin(){
  placements.cancel();sounding.close();detail.open=false;view.cover(false,false);down=null
  $('#playStops .hotkeys')?.before(renderProfile)
  applyDisplay()
  if(startingAtCrossing&&$('#leaveBay'))$('#leaveBay').title='退出游戏并返回主菜单'
 },
 finish(){
  $('#lightPanel').append(renderProfile);applyDisplay();applyLayers();mark();map.mount()
  const back=fromTitle&&!changingView
  fromTitle=false
  if(back)showMain()
 }
})
const sounding=sectionTool({
 button:$('#profileTool'),canvas,view,map:()=>$('#plotMap'),
 read:()=>({tiles:state.tiles,columns:survey.width,rows:survey.rows,height:state.height,origin:[survey.x,survey.z],sea:survey.sea,cell:map.cell()}),
 prepare:()=>{placements.cancel();if(map.ranging())$('#rangeClose').click()},
 blocked:()=>!map.open()||tour.active()||placements.active()||map.ranging()||bench.open||!!document.querySelector('dialog[open]'),
 focus:i=>map.focus(i),
 initial:g=>g.cell>=0?null:[[-6,0],[-6,61]],
 refit(){if(map.open()&&!tour.active()&&(current===6&&!focus||focus&&node(selected)?.id.startsWith('tile_')))setCamera()}
})
function address(hash){
 history.replaceState(null,'',location.pathname+location.search+hash)
}
function showMain(){
 placements.cancel();sounding.close();detail.open=false;down=null
 ambience?.set(false)
 address('#menu')
 gate.phase('menu')
}
function closeMain(){
 if(titleActive){
  titleActive=false;view.cinematic(false);view.light($('#sky').value)
  applyLayers();mark();map.mount()
 }
 gate.phase('off')
 resize();dirty=true
}
$('#menuHome').onclick=showMain
$('#bayEdit').onclick=()=>{
 closeMain()
 address('#'+(map.open()?'terrain':shots[current][0]))
 if(audioWanted)startSound().set(true)
}
$('#bayStart').onclick=()=>{
 closeMain()
 if(map.open())setEditor(false)
 $('#sky').value='night';$('#sky').onchange()
 weather=1;$('#rain').textContent='细雨'
 address('#play')
 startingAtCrossing=fromTitle=true
 try{tour.start(true)}finally{startingAtCrossing=false}
}
function navigate(){
 changingView=true
 try{placements.cancel();tour.stop()}finally{changingView=false}
 if(gate.open&&gate.dataset.phase!=='load')closeMain()
 const [id,part]=location.hash.slice(1).split('/')
 if(id!=='terrain'&&map.open()&&state.types.has(id)&&!id.startsWith('tile_'))setEditor(false)
 if(!id||id==='menu'||id==='play'){
  goShot(0)
  if(gate.dataset.phase!=='load')showMain()
  return
 }
 if(id==='terrain'){
  if(!map.open())setEditor(true)
  const c=surveyCells.find(c=>c.address===part?.toUpperCase())
  if(c)map.focus(c.cell)
  else if(selected!==ROOT||current!==6||focus)goShot(6)
  if(part==='section')sounding.open()
 }else if(id!=='palm_bay'&&state.types.has(id)){
  const k=assetTarget(state.types,location.hash)
  if(id==='diner_booth')expanded.add('diner_meal')
  if(state.index.get(k)?.id!==id)select(k)
  else choose(k)
 }else goShot(Math.max(0,shots.findIndex(s=>s[0]===id)),true)
}
addEventListener('hashchange',navigate)
const assembled=performance.now()
if(!linkTime){
 stage('加载材质',.88,'准备水面、街灯与投影')
 await programs
}
stage('准备画面',.91,'计算岸线、灯光与倒影')
await breathe()
addEventListener('resize',resize);document.addEventListener('fullscreenchange',resize);resize();navigate()
$('#wind').onclick=()=>{
 windEnabled=!windEnabled
 $('#wind').textContent=windEnabled?'微风':'无风'
 $('#wind').setAttribute('aria-pressed',String(windEnabled))
 dirty=true
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&selected!==ROOT){
  selected=ROOT;frame=ROOT;focus=false;tight=false;clearFilter()
  clearance=null
  camera.near=Math.max(.00065,Math.min(.13,camera.position.distanceTo(orbit.target)*.028))
  camera.updateProjectionMatrix()
  mark();renderTree();inspector();viewHint()
 }
})
const counters=new URLSearchParams(location.search).has('stats')
const performanceReadout=counters?document.body.appendChild(document.createElement('output')):null
let firstTick=0,images=0
if(performanceReadout){
 performanceReadout.style.cssText='position:fixed;top:64px;left:50%;transform:translateX(-50%);background:#031428d9;color:#87f4db;padding:6px;font:12px monospace;z-index:12;pointer-events:none'
 performanceReadout.ariaLabel='渲染统计'
}
function measurement(t){
 if(!counters)return
 if(!firstTick)firstTick=t
 images++
 if(t-firstTick>1250){
  const {sampleWidth,sampleHeight,calls,triangles,cached,roadPasses,waterPasses,bottomPasses,fastFrames,lastMovingCost,shadows}=view.stats()
  performanceReadout.textContent=[(1000*images/(t-firstTick)).toFixed(1)+' FPS',sampleWidth+'×'+sampleHeight+' → '+canvas.width+'×'+canvas.height,calls+' 次绘制',triangles+' 三角面',cached?'复用静态层':'整帧','路影 '+roadPasses+' · 海影 '+waterPasses+' · 海草 '+bottomPasses,fastFrames+' 次移动 · '+lastMovingCost+' 面',shadows+' 次投影',loadReport].join(' · ')
  images=0;firstTick=t
 }
}
let last=0,windTick=0,seaTick=0,titleActive=false,titleTime=0
const quietTitle=matchMedia('(prefers-reduced-motion: reduce)')
function aerial(t){
 if(!titleActive){
  titleActive=true;titleTime=t
  view.terrain(false,-999,-999);view.cover(false);view.cinematic(true);view.light('night');view.mark(null)
  last=-100
 }
 if(t-last<39)return
 last=t
 const sec=quietTitle.matches?0:(t-titleTime)*.001
 const angle=.415+.185*Math.sin(sec*.214),r=78+5*Math.cos(sec*.27)
 camera.clearViewOffset()
 camera.aspect=canvas.clientWidth/canvas.clientHeight
 camera.near=.65;camera.far=440;camera.zoom=1;camera.fov=37
 camera.position.set(r*Math.cos(angle),24+2.7*Math.sin(sec*.25),r*Math.sin(angle)+10)
 camera.lookAt(-5,5.4,13.8)
 camera.updateProjectionMatrix()
 view.draw(t*.001,true,1,true,true)
}
function loop(t){
 if(!document.hidden&&gate.open&&gate.dataset.phase==='menu'){
  aerial(t);requestAnimationFrame(loop);return
 }
 if(bench.open||document.hidden||gate.open&&gate.dataset.phase!=='load'){requestAnimationFrame(loop);return}
 tour.tick(t)
 const dry=tour.active()?tour.indoors():indoor||sheltered
 const rain=dry?0:weather
 const wind=windEnabled&&!dry&&t-windTick>66
 const tide=!dry&&t-seaTick>41
 if(dirty||view.pending()||wind||tide||rain&&t-last>39){
  view.draw(t/1000,dirty,rain,wind,tide)
  measurement(t)
  if(tide)seaTick=t
  if(wind)windTick=t
  dirty=false;last=t
 }
 requestAnimationFrame(loop)
}
stage('绘制首帧',.965,'渲染海湾夜景')
await breathe()
loop(0)
stage('街区就绪',1,'')
const loadReport=(parallel?parallel+' 线程':'单线程')+' · 预备 '+Math.round(built-startup)+' ms · 组装 '+Math.round(assembled-built)+' ms · 链接 '+Math.round(linkTime)+' ms · 初帧 '+Math.round(performance.now()-startup)+' ms'
if(performanceReadout)performanceReadout.textContent=loadReport
if(['','#menu','#play'].includes(location.hash))gate.phase('menu')
else gate.phase('off')

