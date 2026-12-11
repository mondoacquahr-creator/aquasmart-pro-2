const assert=require('node:assert/strict'),g=require('./engine.js');let n=0;function test(name,f){f();n++;console.log('PASS '+name)}
const p=[[0,0],[20,0],[20,20],[0,20]];
test('pravokutnik 400 m2',()=>assert.equal(g.area(p),400));
test('bazen unutra, 6 m najmanja udaljenost',()=>{let r=g.assess(p,g.rectangle(10,10,8,4));assert.equal(r.contained,true);assert.equal(r.clearance,6)});
test('izvan granice',()=>assert.equal(g.assess(p,g.rectangle(19,10,8,4)).contained,false));
test('dodir granice',()=>assert.equal(g.assess(p,g.rectangle(4,10,8,4)).contained,false));
test('rotacija',()=>assert.ok(Math.abs(g.area(g.rectangle(10,10,8,4,45))-32)<1e-8));
test('konkavni poligon presijecanje',()=>assert.equal(g.assess([[0,0],[20,0],[20,20],[12,20],[12,8],[8,8],[8,20],[0,20]],g.rectangle(10,12,16,2)).contained,false));
test('odbija samopresijecanje',()=>assert.throws(()=>g.valid([[0,0],[10,10],[0,10],[10,0]])));
test('odbija negativne dimenzije',()=>assert.throws(()=>g.rectangle(0,0,-1,2)));
test('GeoJSON EPSG3765',()=>assert.equal(g.importPolygon({type:'Polygon',coordinates:[[[450000,5020000],[450020,5020000],[450020,5020020],[450000,5020020],[450000,5020000]]]}).length,4));
test('odbija stupnjeve',()=>assert.throws(()=>g.importPolygon({type:'Polygon',coordinates:[[[14,45],[15,45],[15,46],[14,45]]]})));
test('odbija rupe',()=>assert.throws(()=>g.importPolygon({type:'Polygon',coordinates:[p,p]})));
test('100 m2 samo kandidat',()=>assert.match(g.national('private-buried',100),/Moguća/));
test('iznad 100 m2',()=>assert.match(g.national('private-buried',100.1),/Izvan/));
test('javni bazen nije automatiziran',()=>assert.match(g.national('public',32),/Izvan/));
test('WFS URL',()=>assert.match(g.wfsUrl([502195,5012777,502292,5012835]),/CadastralParcel/));
test('neograničen WFS upit odbijen',()=>assert.throws(()=>g.wfsUrl([100000,4500000,900000,5300000])));
console.log(n+' tests passed');
