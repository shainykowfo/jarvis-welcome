import pathlib, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from jarvis.wake import hit

YES = ["Wake up, daddy's home.", "wake up daddys home", "Wake up! Daddy’s home!", "wake up, daddy is home", "Hey Jarvis, wake up, daddy's back", "wake up daddy at home", "wake up daddy home", "Wake up, Dad is home.",
       "просыпайся папочка вернулся", "просыпася папочка вернулся", "джарвис просыпайся папочка вернулся", "Просыпайся, папочка дома.", "просыпайсяпапочка вернулся", "просыпайся же папочка наконец вернулся", "прасыпайся папочка вернулса", "просыпайся памачка вернулся", "просыпайся папа очка вернулся"]
NO = ["wake up, honey, dinner is ready", "daddy went home early", "wake up, daddy went home early", "wake up, buddy", "daddy's home", "wake up", "wake up, mommy's home", "don't wake up, daddy's home", "daddy's home, wake up",
      "джарвис папочка вернулся", "папочка вернулся", "просыпайся", "просыпайся бабочка вернулась", "просыпайся пора в школу", "просыпайся мама вернулась", "просыпайся папа вернулся", "папочка вернулся просыпайся", "просыпайся папочка зовёт завтракать"]


class Phrase(unittest.TestCase):
    def test_yes(self): self.assertEqual([s for s in YES if not hit(s)], [])
    def test_no(self): self.assertEqual([s for s in NO if hit(s)], [])
    def test_chosen_language(self):
        self.assertFalse(hit(YES[0], "ru")); self.assertFalse(hit(YES[-1], "en")); self.assertTrue(hit(YES[0], "en")); self.assertTrue(hit(YES[-1], "ru"))


if __name__ == "__main__": unittest.main()
