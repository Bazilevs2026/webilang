import unittest
from lifecycle import Lifecycle

class LifecycleTest(unittest.TestCase):
    def test_no_show(self):
        c=Lifecycle(0,20)
        self.assertEqual(c.tick(299,0),"waiting")
        self.assertEqual(c.tick(300,0),"ended")
    def test_one_leaves(self):
        c=Lifecycle(0,20)
        c.start(5)
        self.assertEqual(c.tick(5,2),"active")
        self.assertEqual(c.tick(400,1),"active")
    def test_rejoin(self):
        c=Lifecycle(0,20)
        c.start(5)
        c.tick(5,2)
        c.tick(10,0)
        self.assertEqual(c.tick(309,0),"waiting")
        self.assertEqual(c.tick(309,1),"active")
        c.tick(310,0)
        self.assertEqual(c.tick(609,0),"waiting")
        self.assertEqual(c.tick(610,0),"ended")
    def test_late_rejoin_cannot_revive_room(self):
        c=Lifecycle(0,20)
        self.assertEqual(c.tick(301,1),"ended")
    def test_duration(self):
        c=Lifecycle(0,10)
        c.start(5)
        c.tick(5,2)
        self.assertEqual(c.tick(604,2),"active")
        self.assertEqual(c.tick(605,2),"ended")

if __name__=="__main__":
    unittest.main()
