from pathlib import Path
from playwright.sync_api import sync_playwright
import json

def feature(ref,x):
 return f'''<wfs:member><cp:CadastralParcel><cp:nationalCadastralReference>{ref}</cp:nationalCadastralReference><cp:geometry><gml:Polygon srsName="EPSG:3765"><gml:exterior><gml:LinearRing><gml:posList>{x} 5020000 {x+20} 5020000 {x+20} 5020020 {x} 5020020 {x} 5020000</gml:posList></gml:LinearRing></gml:exterior></gml:Polygon></cp:geometry></cp:CadastralParcel></wfs:member>'''
def collection(*f):return '<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:cp="http://inspire.ec.europa.eu/schemas/cp/4.0" xmlns:gml="http://www.opengis.net/gml/3.2">'+''.join(f)+'</wfs:FeatureCollection>'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox']);page=b.new_page(viewport={'width':390,'height':844},accept_downloads=True);errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.set_content(Path(__file__).with_name('ui.html').read_text());q=page.locator
 q('#municipality').fill('Kastav');assert 'čl. 27.' in q('#localRule').inner_text() and q('#setback').input_value()=='';q('#municipality').fill('Rijeka');assert q('#localRule').inner_text()=='';print('PASS: lokalna odredba ograničena na Kastav, ne primjenjuje se automatski')
 q('#demo').click();q('#status0').select_option('review');q('#date0').fill('2026-12-11');q('#src0').fill('Izvor');q('#note0').fill('Bilješka');q('#setback').fill('3');q('#setbackSource').fill('Izvor');q('#length').fill('9');assert q('#status0').input_value()=='unknown' and q('#date0').input_value()=='' and q('#note0').input_value()=='Bilješka' and q('#setback').input_value()=='' and q('#revisionNotice').is_visible();print('PASS: izmjena dimenzija poništava status i odmak, zadržava bilješku')
 q('#status1').select_option('review');q('#map').click(position={'x':120,'y':100});assert q('#status1').input_value()=='unknown';print('PASS: pomicanje bazena poništava nalaze')
 q('#municipality').fill('Kastav');q('#ko').fill('TEST');q('#parcel').fill('123/4');q('#crs').check();q('#axes').select_option('EN');q('details summary').click();xml=collection(feature('TEST-A',450000),feature('TEST-B',450100));
 def upload(txt):q('#wfsFile').set_input_files({'name':'test.xml','mimeType':'application/xml','buffer':txt.encode()})
 upload(xml);page.wait_for_function("document.querySelector('#wfsCandidate').options.length===3");q('#wfsCandidate').select_option('1');q('#wfsReference').fill('TEST-A');q('#useCandidate').click();assert 'točno podudarnu' in q('#wfsStatus').inner_text() and q('#plotArea').inner_text()=='—';print('PASS: pogrešna referenca ne učitava geometriju')
 q('#wfsReference').fill('TEST-B');q('#useCandidate').click();assert '400' in q('#plotArea').inner_text() and 'TEST-B' in q('#geoSource').input_value();print('PASS: odabir druge čestice iz sintetičke WFS kolekcije')
 with page.expect_download() as dl:q('#export').click()
 data=json.loads(Path(dl.value.path()).read_text());assert data['schemaVersion']=='0.3' and data['parcel']['geometry']['coordinates'][0][0]==450100 and data['parcel']['geometry']['verified'] is False and data['revision']>0;print('PASS: JSON revizija i točna odabrana geometrija, verified=false')
 q('#parcel').fill('456');assert q('#wfsCandidate').is_disabled() and q('#useCandidate').is_disabled() and q('#plotArea').inner_text()=='—';print('PASS: promjena čestice uklanja WFS kandidate')
 for name,txt,expected in [('duplikat',collection(feature('X',450000),feature('X',450100)),'Duplikati'),('neispravni tip','<Other/>','FeatureCollection'),('DTD','<!DOCTYPE x>'+xml,'DTD')]:
  upload(txt);page.wait_for_function('(x)=>document.querySelector("#wfsStatus").textContent.includes(x)',arg=expected);assert q('#useCandidate').is_disabled();print('PASS: odbijen '+name)
 assert not errors,errors;b.close()
