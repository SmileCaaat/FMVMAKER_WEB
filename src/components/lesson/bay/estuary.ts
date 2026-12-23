// Schematic routes, not a routable network. The backdrop shares this Web Mercator frame.
type Position = [number, number];
type Pin = [name: string, point: Position, dx: number, dy: number];
type Route = {
  line: Position[];
  pins: Pin[];
  view: [zoom: number, centerX: number, centerY: number];
  color: string;
  name: string;
};

function mercator(lat: number) {
  return Math.asinh(Math.tan(lat * Math.PI / 180)) * 180 / Math.PI;
}

export function project([lng,lat]: Position): Position {
  return [(lng - 112.59)*510, (mercator(23.605) - mercator(lat))*510];
}

const bridge: Position[] = [
  [113.583,22.205],[113.584,22.212],[113.631,22.242],[113.665,22.253],
  [113.682,22.263],[113.698,22.275],[113.726,22.283],[113.7844,22.2831],
  [113.8424,22.2826],[113.871,22.275],[113.898,22.291],[113.917,22.295],
  [113.933,22.292],[113.939,22.307],[113.951,22.317],
];
const rail: Position[] = [
  [114.164,22.303],[114.155,22.356],[114.119,22.421],[114.049,22.542],
  [114.024,22.61],[113.945,22.748],[113.815,22.826],[113.667,22.859],
  [113.493,22.861],[113.329,22.884],[113.261,22.989],
];
const channel: Position[] = [
  [113.826,22.604],[113.807,22.599],[113.765,22.573],[113.743,22.561],
  [113.695,22.546],[113.679,22.548],[113.652,22.558],[113.618,22.553],
  [113.604,22.554],[113.567,22.546],[113.546,22.544],
];
const north: Position[] = [
  [113.598,23.137],[113.574,23.206],[113.566,23.279],[113.532,23.343],
  [113.48,23.384],[113.411,23.383],[113.346,23.366],[113.302,23.398],
];
const south: Position[] = [
  north[0],[113.598,23.078],[113.641,23.021],[113.674,22.944],[113.665,22.862],
  [113.724,22.809],[113.778,22.728],[113.812,22.643],
];
const seaView: Route['view'] = [1.58,625,650];
const railView: Route['view'] = [1.22,574,491];
const airView: Route['view'] = [1.14,485,422];
const portView: Route['view'] = [1.88,632,678];
const red = '#ba4128', blue = '#244e9b', purple = '#734587', green = '#036556';
const zh: Pin = ['珠海口岸',bridge[0],-105,-61];
const mo: Pin = ['澳门',[113.551,22.187],-74,53];
const hk: Pin = ['香港口岸',bridge[bridge.length-1],95,-49];
const west: Pin = ['香港西九龙',rail[0],-12,65];
const futian: Pin = ['福田',rail[3],77,-18];
const sz: Pin = ['深圳北',rail[4],85,-46];
const gz: Pin = ['广州南',rail[10],-82,-50];
const xt: Pin = ['新塘南',north[0],93,0];
const baiyun: Pin = ['白云机场',north[7],-105,22];
const baoan: Pin = ['宝安机场',south[7],-110,-7];
const zhongshan: Pin = ['中山马鞍岛',channel[channel.length-1],-80,66];
const shenzhen: Pin = ['深圳机场互通',channel[0],-25,-64];

export const routes: Record<string,Route> = {
  bridge: { line: bridge, pins:[zh,mo,hk], view:seaView, color:red, name:'港珠澳大桥' },
  railGz: { line:rail, pins:[west,sz,['虎门',rail[7],-46,62],gz], view:railView, color:blue, name:'广深港高铁' },
  railSz: { line:rail.slice(0,5), pins:[west,sz], view:railView, color:blue, name:'西九龙至深圳北' },
  railFt: { line:rail.slice(0,4), pins:[west,futian], view:railView, color:blue, name:'西九龙至福田' },
  szZs: { line:channel, pins:[zhongshan,shenzhen], view:[1.65,569,559], color:purple, name:'深中通道' },
  airNorth: { line:north, pins:[xt,baiyun], view:airView, color:green, name:'新塘南至白云机场' },
  airSouth: { line:south, pins:[xt,baoan], view:airView, color:green, name:'新塘南至深圳机场' },
  airAll: { line:[...north].reverse().concat(south.slice(1)), pins:[baiyun,xt,baoan], view:airView, color:green, name:'穗深城际' },
  hkNorth: { line:[...bridge].reverse(), pins:[hk,zh], view:portView, color:red, name:'港车北上' },
  moNorth: { line:[mo[1],[113.566,22.208],[113.579,22.194],zh[1]], pins:[mo,zh], view:[3.35,524,733], color:red, name:'澳车北上' },
  gdSouth: { line:bridge, pins:[zh,hk], view:portView, color:red, name:'粤车南下' },
  qingmao: { line:[], pins:[['青茂口岸',[113.543,22.216],-123,-37]], view:[2.7,532,710], color:red, name:'合作查验' },
  hengqin: { line:[], pins:[['横琴口岸',[113.545,22.139],-127,56]], view:[2.7,532,710], color:red, name:'合作查验' },
  kowloon: { line:[], pins:[west], view:[2.4,778,672], color:blue, name:'一地两检' },
};

export const cities: [name: string, lng: number, lat: number][] = [
  ['广州',113.264,23.134],['佛山',113.123,23.023],['东莞',113.751,23.023],
  ['中山',113.392,22.517],['深圳',114.058,22.55],['香港',114.17,22.31],
  ['澳门',113.55,22.188],['珠海',113.572,22.271],['江门',113.081,22.576],
  ['惠州',114.416,23.112],
];

export const overviewRoutes = ['bridge','railGz','szZs','airAll'];
