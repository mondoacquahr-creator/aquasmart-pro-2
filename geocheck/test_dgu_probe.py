import unittest
from dgu_probe import url_for,validate,MAX_BYTES
class TestProbe(unittest.TestCase):
 def test_capabilities(self):self.assertIn('REQUEST=GetCapabilities',url_for('capabilities'))
 def test_schema(self):self.assertIn('DescribeFeatureType',url_for('schema'))
 def test_bbox(self):self.assertIn('count=100',url_for('bbox',[502195,5012777,502292,5012835]))
 def test_large_bbox(self):
  with self.assertRaises(ValueError):url_for('bbox',[100000,4500000,900000,5300000])
 def test_nan_bbox(self):
  with self.assertRaises(ValueError):url_for('bbox',[float('nan'),5012777,502292,5012835])
 def test_valid_xml(self):self.assertIn('FeatureCollection',validate('bbox',b'<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0"/>'))
 def test_wrong_root(self):
  with self.assertRaises(ValueError):validate('bbox',b'<ExceptionReport/>')
 def test_dtd(self):
  with self.assertRaises(Exception):validate('bbox',b'<!DOCTYPE x><x/>')
 def test_oversize(self):
  with self.assertRaises(ValueError):validate('bbox',b'x'*(MAX_BYTES+1))
if __name__=='__main__':unittest.main()
