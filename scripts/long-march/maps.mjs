import fs from 'node:fs';
import path from 'node:path';

const views=JSON.parse(fs.readFileSync(new URL('views.json',import.meta.url),'utf8'));
const merc=lat=>180/Math.PI*Math.asinh(Math.tan(lat*Math.PI/180));
function project(name,[lon,lat]){
  const [lon0,lat0,k,cx,cy]=views[name];
  return [Math.round(cx+(lon-lon0)*k), Math.round(cy+(merc(lat0)-merc(lat))*k)];
}
const colors=['#aa2318','#006767','#754182','#9a4c08'];
const credit='方向示意　·　地形数据 Mapzen / USGS';
function chart(name,chapter,title,overview,summary,lines,places){
  return {
    kind:'routes',chapter, title, overview, summary,credit,
    routes:lines.map(([title,caption,detail,points],i)=>({title,caption,detail,color:colors[i],path:points.map(p=>project(name,p))})),
    pins:places.map(([label,lon,lat,dx,dy,routes,overview=false])=>{
      const [x,y]=project(name,[lon,lat]);
      return {name:label,x,y,dx,dy,routes,overview};
    }),
  };
}

// Generalised regional tracks connecting selected milestones. Not navigation paths.
// Similar stretches shared by the 2nd and 4th fronts are shown as separate strands.
export function buildMaps(){
  const armies=chart('各路红军地势','第一幕　绝境','各路红军','合看四路','从不同苏区出发，沿不同方向突围，先后向西北汇聚。',[
    ['中央红军','1934年10月 · 中央苏区','从江西出发，突破封锁。经湘江、遵义、金沙江，翻越雪山，向陕北进军。',[
      [115.41,25.95],[114.92,25.45],[114.31,25.36],[113.3,25.15],[112.11,25.42],[111.33,25.58],[110.67,25.87],
      [109.78,26.15],[109.23,26.14],[108.27,26.24],[107.47,26.71],[106.93,27.72],[106.38,28.13],[105.65,28.28],[104.98,27.84],[106.31,28.12],
      [106.92,27.72],[106.21,27.98],[106.68,26.79],[106.94,26.39],[105.61,25.72],[104.17,25.73],[103.06,25.31],
      [102.43,26.30],[102.26,27.85],[102.28,29.23],[102.23,29.92],[102.84,30.37],[102.36,31.0],[102.72,31.8],
      [103.04,32.55],[103.18,33.6],[103.91,34.05],[104.24,34.25],[105.23,35.21],[106.2,35.74],[107.27,36.29],[108.17,36.93]
    ]],
    ['红25军','1934年11月 · 鄂豫皖苏区','从河南罗山何家冲出发，转战豫西，进入陕南，创建鄂豫陕根据地。',[
      [114.38,31.82],[113.83,32.5],[113.27,32.68],[113.17,33.37],[112.55,33.46],[111.67,33.59],[110.89,33.58],[110.16,33.71],[109.58,33.81],[108.83,34.02],[107.85,33.91],[107.15,34.18],[106.35,34.54],[106.38,35.38],[106.67,35.57],[107.68,35.47],[108.34,35.77],[109.03,36.34],[109.95,36.98]
    ]],
    ['红四方面军','川陕革命根据地 · 强渡嘉陵江','西渡嘉陵江，与中央红军在懋功地区会师。经历北上、南下，再度北上。',[
      [106.98,31.87],[105.94,31.73],[105.45,31.82],[104.72,31.83],[103.87,31.82],[103.55,31.62],[103.13,31.44],[102.36,31.0],
      [102.57,31.95],[102.88,32.55],[102.91,33.56],[102.27,33.11],[101.71,32.91],[102.12,31.85],[102.42,30.8],[101.84,30.1],[101.1,30.48],[99.99,31.62],
      [100.95,32.37],[101.71,32.91],[102.67,33.61],[103.42,34.22],[103.99,34.8],[104.53,35.28],[105.05,35.69]
    ]],
    ['红二、红六军团','1935年11月 · 湘鄂川黔根据地','从湖南桑植出发，转战湘黔滇，渡金沙江，经甘孜继续北上。',[
      [110.17,29.4],[110.48,29.13],[111.14,28.64],[111.21,27.8],[110.18,27.2],[109.26,27.08],[108.8,27.76],
      [107.95,27.64],[106.28,26.98],[105.29,27.29],[104.72,26.65],[104.47,25.81],[103.66,25.37],[102.72,25.58],[101.46,25.37],[100.63,25.62],
      [100.18,26.86],[99.95,27.31],[99.72,27.82],[99.37,28.55],[99.77,29.97],[99.94,31.56],[100.6,32.32],[101.44,32.9],
      [102.48,33.56],[103.31,33.88],[104.08,34.1],[104.6,34.68],[105.76,35.12],[105.98,35.75]
    ]]
  ],[
    ['于都',115.41,25.95,19,-31,[0],true],['湘江',110.67,25.87,29,-41,[0]],['遵义',106.93,27.72,36,4,[0],true],
    ['金沙江',102.43,26.3,-38,11,[0]],['懋功',102.36,31.0,36,30,[0,2],true],
    ['吴起镇',108.17,36.93,-32,-28,[0],true],['何家冲',114.38,31.82,34,11,[1],true],
    ['独树镇',113.17,33.37,38,-13,[1]],['沣峪口',108.83,34.02,26,40,[1]],
    ['永坪镇',109.95,36.98,34,10,[1],true],['川陕苏区',106.98,31.87,44,-12,[2],true],
    ['嘉陵江',105.94,31.73,-6,56,[2]],['会宁',105.05,35.69,-47,-28,[2],true],
    ['桑植',110.17,29.4,44,-18,[3],true],['甘孜',99.99,31.62,-24,-42,[2,3],false],['丽江',100.18,26.86,-40,15,[3]],['将台堡',105.98,35.75,12,53,[3],true]
  ]);
  armies.next='进入湘江战役';

  const grass=chart('松潘草地地势','第二幕　转折','三过松潘草地','合看三次行进','同一片草地，北上、南下、再北上。图中选取部分队伍示意行进方向。',[
    ['一过草地 · 北上','1935年8月','懋功会师后，两河口会议定下北上方针。松潘通道受阻，右路军经毛儿盖向班佑、包座前进。',[
      [102.36,31.0],[102.55,31.4],[102.73,31.9],[103.06,32.60],[102.86,32.93],[102.97,33.23],[103.06,33.52],[103.34,33.56],[103.64,33.54]
    ]],
    ['二过草地 · 南下','1935年9月','包座战役后，张国焘坚持南下。刚走出草地的红四方面军部分部队折返，又一次穿越草地。',[
      [103.64,33.54],[103.33,33.45],[103.06,33.52],[102.76,33.22],[102.54,32.9],[102.32,32.54],[102.24,32.04],[102.31,31.58]
    ]],
    ['三过草地 · 再北上','1936年夏','甘孜会师后再度北上。图示经壤塘、阿坝向川甘交界行进的一路。',[
      [99.99,31.62],[100.53,31.98],[100.98,32.27],[101.23,32.57],[101.71,32.91],[102.1,33.05],[102.63,33.47],[103.06,33.52],[103.34,33.69]
    ]]
  ],[
    ['懋功',102.36,31,-30,24,[0],true],['毛儿盖',103.06,32.60,-31,36,[0],true],
    ['班佑',103.06,33.52,-29,-43,[0,1,2],true],['包座',103.64,33.54,30,-26,[0,1],true],
    ['松潘',103.6,32.65,31,11,[0,1],true],['甘孜',99.99,31.62,-28,20,[2],true],
    ['壤塘',100.98,32.27,-30,-28,[2]],['阿坝',101.71,32.91,-44,-28,[1,2],true]
  ]);
  grass.next='长征回顾';
  return {armies,grass};
}

const svg=body=>`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
<style>text{font-family:"Noto Serif SC","SimSun",serif;font-weight:800;fill:#452515}.tag{font-family:"Microsoft YaHei",sans-serif;font-weight:600}.pin{stroke:#fff2d3;stroke-width:9;stroke-linejoin:round;paint-order:stroke;}</style>
${body}</svg>`;
export function writeOptions(dir,groups) {
  const files=(name,body)=>fs.writeFileSync(path.join(dir,name+'.svg'),svg(body));
  const [x,y]=project('赤水沙盘地势',[106.93,27.72]);
  const paths=[
    `M${x},${y} Q1070 550 1035 390 T950 160`,
    `M${x},${y} Q1340 670 1495 580 T1725 450`,
    `M${x},${y} C950 560 902 710 1030 778 S1280 816 1338 728`
  ];
  const places=[
    [x,y,'遵义',0,-32],[950,160,'入川方向',0,-38],[1725,450,'湘西方向',0,-44],
    [1145,824,'川黔边境',0,32]
  ];
  const letters=['A','B','C'];
  const captions=[['北渡长江，进入四川，','与红四方面军会合。'],['掉头向东，转战湘西，','与红二、红六军团会合。'],['建立根据地，开展游击战争。','']];
  const stops=[[995,315],[1507,562],[973,726]];

  const letter=(i,fill)=>`<g transform="translate(${stops[i].join(' ')})"><circle r="32" fill="${fill}" stroke="#ffefd1" stroke-width="4"/><text text-anchor="middle" style="fill:white" font-size="39" y="14">${letters[i]}</text></g>`;
  files('三条行动方案',`
    <text x="77" y="92" font-size="33" style="fill:#8f2116">第二幕　转折　／　沙盘推演</text>
    <text x="70" y="187" font-size="61">如果由你指挥，</text>
    <text x="70" y="262" font-size="61" style="fill:#8f2116">将往哪里走？</text>
    ${groups.map((_,i)=>`<text x="85" y="${437+i*215}" font-size="34" class="tag">${captions[i][0]}<tspan x="85" dy="44">${captions[i][1]}</tspan></text>`).join('')}
    <text x="81" y="1000" class="tag" font-size="30">课堂投票　·　选择一条路线</text>
    <text x="81" y="1046" class="tag" font-size="20">假设方案示意　·　地形数据 Mapzen / USGS</text>
    <text x="1834" y="67" font-size="27">北</text><path d="M1848 79l-16 54 16-12 16 12z" fill="#512c1a"/>
    ${paths.map((p,i)=>`<path d="${p}" fill="none" stroke="#fff3d7" stroke-width="15"/><path d="${p}" fill="none" stroke="#684630" stroke-width="7" stroke-dasharray="20 11"/>${letter(i,'#603f2e')}`).join('')}
    ${places.map(([x,y,t,dx,dy],i)=>`<g transform="translate(${x} ${y})">${i===0?'<circle r="15" fill="#8e2116" stroke="#fff6dd" stroke-width="5"/>':''}<text text-anchor="middle" x="${dx}" y="${dy}" class="pin" font-size="42">${t}</text></g>`).join('')}`);
  paths.forEach((p,i)=>files('方案'+letters[i],`
    <defs><marker id="head" markerWidth="4" markerHeight="4" refX="2.7" refY="2" orient="auto"><path d="M0 0 L4 2 L0 4 1 2Z" fill="#af2417"/></marker></defs>
    <path d="${p}" fill="none" stroke="#af2417" stroke-linecap="round" stroke-width="12" marker-end="url(#head)" pathLength="1" stroke-dasharray="1">
      <animate attributeName="stroke-dashoffset" from="1" to="0" dur="1.2s" fill="freeze"/>
    </path>${letter(i,'#a31d0d')}`));
}
