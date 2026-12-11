from pathlib import Path
from playwright.sync_api import sync_playwright
GML='''<gml:Polygon xmlns:gml="http://www.opengis.net/gml/3.2" srsName="urn:ogc:def:crs:EPSG::3765"><gml:exterior><gml:LinearRing><gml:posList srsDimension="2">450000 5020000 450020 5020000 450020 5020020 450000 5020020 450000 5020000</gml:posList></gml:LinearRing></gml:exterior></gml:Polygon>'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox']); page=b.new_page(viewport={'width':390,'height':844}); errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.set_content(Path(__file__).with_name('ui.html').read_text())
 page.locator('#demo').click();page.locator('#status0').select_option('review');page.locator('#note0').fill('Test');page.locator('#setback').fill('2');page.locator('#parcel').fill('123/4');assert page.locator('#plotArea').inner_text()=='—';assert page.locator('#status0').input_value()=='unknown';assert page.locator('#setback').input_value()=='';assert page.locator('#identityNotice').is_visible();print('PASS: promjena identiteta briše geometriju i lokalne nalaze')
 page.locator('#crs').check();page.locator('#axes').select_option('EN');page.locator('#gml').set_input_files({'name':'test.gml','mimeType':'application/xml','buffer':GML.encode()});page.wait_for_function("document.querySelector('#plotArea').textContent.includes('400')");assert '6 m' in page.locator('#clearance').inner_text();print('PASS: uvoz fiktivnog GML-a 400 m2, odmak 6 m')
 for name,xml,axes in [('pogrešan CRS',GML.replace('3765','4326'),'EN'),('neodabrane osi',GML,''),('DTD','<!DOCTYPE x>'+GML,'EN'),('kriva orijentacija',GML,'NE')]:
  page.locator('#axes').select_option(axes);page.locator('#gml').set_input_files({'name':'test.gml','mimeType':'application/xml','buffer':xml.encode()});page.wait_for_function("document.querySelector('#error').textContent.length > 0 && document.querySelector('#plotArea').textContent === '—'");print('PASS: odbija '+name)
 assert not errors,errors
 b.close()
