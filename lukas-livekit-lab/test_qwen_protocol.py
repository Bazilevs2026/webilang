import unittest
from qwen_protocol import endpoint, settings, usage_cost

class QwenProtocolTest(unittest.TestCase):
    def test_endpoint_and_allowlist(self):
        self.assertIn('model=qwen3.8-omni-flash-realtime',endpoint('ws-test123','qwen-3.8'))
        self.assertIn('model=qwen3.5-omni-flash-realtime',endpoint('ws-test123','qwen-3.5'))
        with self.assertRaises(ValueError): endpoint('evil.com/path','qwen-3.8')
        with self.assertRaises(KeyError): endpoint('ws-valid','other')
    def test_wire_audio_formats_and_turn_mode(self):
        for engine, vad in [('qwen-3.8','semantic_vad_ec'),('qwen-3.5','semantic_vad')]:
            s=settings(engine,'voice','instruction')
            self.assertEqual(s['audio']['input']['format']['sample_rate'],16000)
            self.assertEqual(s['audio']['output']['format']['sample_rate'],24000)
            self.assertEqual(s['turn_detection']['type'],vad)
    def test_actual_usage_including_context(self):
        u={'input_tokens_details':{'text_tokens':1000,'audio_tokens':2000},'output_tokens_details':{'text_tokens':300,'audio_tokens':400}}
        counts,cost=usage_cost('qwen-3.8',u)
        self.assertEqual(counts,(1000,2000,300,400))
        self.assertAlmostEqual(cost,(230+1860+210+748)/1e6)
        self.assertAlmostEqual(usage_cost('qwen-3.5',u)[1],(550+9000+7080)/1e6)
if __name__=='__main__': unittest.main()
