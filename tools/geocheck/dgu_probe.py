"""Development CLI, not a public API. Only the documented public INSPIRE endpoint."""
import argparse, math, sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError
from defusedxml.ElementTree import fromstring
BASE='https://api.uredjenazemlja.hr/services/inspire/cp/wfs'
MAX_BYTES=2_000_000
WFS='http://www.opengis.net/wfs/2.0'
XSD='http://www.w3.org/2001/XMLSchema'
class NoRedirect(HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs): return None

def url_for(mode,bbox=None):
 params={'SERVICE':'WFS','VERSION':'2.0.0','REQUEST':{'capabilities':'GetCapabilities','schema':'DescribeFeatureType','bbox':'GetFeature'}[mode]}
 if mode!='capabilities': params['TYPENAMES']='cp:CadastralParcel'
 if mode=='bbox':
  if bbox is None or len(bbox)!=4 or not all(math.isfinite(x) for x in bbox): raise ValueError('Nedostaje valjani okvir.')
  a,b,c,d=bbox
  if not (100000<=a<c<=900000 and 4500000<=b<d<=5300000 and c-a<=1000 and d-b<=1000): raise ValueError('EPSG:3765 E,N okvir do 1 km po osi.')
  params.update(bbox=','.join(str(x) for x in bbox),count='100')
 return BASE+'?'+urlencode(params)

def validate(mode,raw):
 if len(raw)>MAX_BYTES: raise ValueError('Odgovor premašuje 2 MB.')
 root=fromstring(raw,forbid_dtd=True,forbid_entities=True,forbid_external=True)
 expected={'capabilities':f'{{{WFS}}}WFS_Capabilities','schema':f'{{{XSD}}}schema','bbox':f'{{{WFS}}}FeatureCollection'}[mode]
 if root.tag!=expected: raise ValueError('Neočekivan XML odgovor: '+str(root.tag))
 return root.tag

OWS='http://www.opengis.net/ows/1.1'
def exception_text(raw):
 """Sažetak OWS ExceptionReport odgovora (siguran parser); None ako nije ExceptionReport."""
 try: root=fromstring(raw[:MAX_BYTES],forbid_dtd=True,forbid_entities=True,forbid_external=True)
 except Exception: return None
 if root.tag!=f'{{{OWS}}}ExceptionReport': return None
 ex=root.find(f'{{{OWS}}}Exception')
 code=ex.get('exceptionCode') if ex is not None else '?'
 txt=(ex.findtext(f'{{{OWS}}}ExceptionText') or '').strip().splitlines() if ex is not None else []
 ora=[l.strip() for l in txt if 'ORA-' in l]
 return f'{code}: '+(ora[-1] if ora else (txt[0] if txt else ''))[:300]

def fetch(mode,bbox=None):
 url=url_for(mode,bbox)
 req=Request(url,headers={'Accept':'application/xml, text/xml, application/gml+xml','User-Agent':'AquaSmart-GeoCheck-Dev/0.3'})
 with build_opener(NoRedirect()).open(req,timeout=12) as res:
  raw=res.read(MAX_BYTES+1)
 validate(mode,raw)
 return raw

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('mode',choices=['capabilities','schema','bbox']);p.add_argument('--bbox',type=float,nargs=4);p.add_argument('--out',required=True,type=Path);args=p.parse_args()
 try:
  if args.out.exists(): raise ValueError('Odredišna datoteka već postoji; ne prepisujem.')
  try: raw=fetch(args.mode,args.bbox)
  except HTTPError as e:
   detail=exception_text(e.read(MAX_BYTES))
   raise RuntimeError(f'HTTP {e.code} od DGU servisa'+(f' – {detail}' if detail else ''))
  with args.out.open('xb') as f:f.write(raw)
  print('Dohvaćen XML očekivanog tipa; identitet i primjenjivost nisu potvrđeni:',args.out)
 except Exception as e:
  print(type(e).__name__+': '+str(e),file=sys.stderr);return 1
 return 0
if __name__=='__main__':sys.exit(main())
