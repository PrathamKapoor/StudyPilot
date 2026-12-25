import unittest
from unittest.mock import patch
import desktop_agent
class DesktopAgentTests(unittest.TestCase):
    def test_valid_tool_plan(self):
        with patch('guide.generate',return_value={'reply':'{"tool":"search_files","query":"AVL"}','truncated':False}) as generate:
            r=desktop_agent.ask(dict(message='Find AVL notes',source='demo',tier='1.7b',mode='plan',confirm=True))
            self.assertEqual(r['action'],{'tool':'search_files','query':'AVL'})
            self.assertEqual(generate.call_args.args[0]['tier'],'1.7b')
    def test_invalid_tool_never_executes(self):
        for reply in ('{"tool":"shell","query":"rm -rf /"}','{"tool":"search_files","query":"AVL","extra":1}','text','[]'):
            self.assertIsNone(desktop_agent.parse_action(reply))
    def test_no_consent_no_inference(self):
        with patch('guide.generate') as generate:
            with self.assertRaises(ValueError):desktop_agent.ask(dict(message='student note',source='local',tier='1.7b',mode='answer',confirm=False))
            generate.assert_not_called()
    def test_all_tiers_selectable(self):
        for tier in ('0.5b','1.7b','4b'):
            with patch('guide.generate',return_value={'reply':'hint','truncated':False}) as generate:
                desktop_agent.ask(dict(message='question',source='demo',tier=tier,mode='answer',confirm=True))
                self.assertEqual(generate.call_args.args[0]['tier'],tier)
