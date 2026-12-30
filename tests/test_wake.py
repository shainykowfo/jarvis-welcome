import pathlib, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from jarvis.wake import hit

YES = ["Wake up, daddy's home.", "wake up daddys home", "Wake up! Daddy’s home!", "wake up, daddy is home", "Hey Jarvis, wake up, daddy's back", "wake up daddy at home", "wake up daddy home", "Wake up, Dad is home.",
       "просыпайся папочка вернулся", "просыпася папочка вернулся", "джарвис просыпайся папочка вернулся", "Просыпайся, папочка дома.", "просыпайсяпапочка вернулся", "просыпайся же папочка наконец вернулся", "прасыпайся папочка вернулса", "просыпайся памачка вернулся", "просыпайся папа очка вернулся"]
YES_DE = ["Wach auf, Daddy ist zuhause.", "wach auf daddy ist zu hause", "Wach auf! Papa ist zuhause", "Jarvis, wach auf, Daddy ist wieder zu Hause", "Wach auf, Daddy ist daheim", "War auf, Danny ist zu Hause."]
NO_DE = ["wach auf", "Daddy ist zuhause", "Wach auf, Mama ist zuhause", "Papa ist nach Hause gegangen", "Wach auf, Papa geht aus dem Haus", "wach auf, daddy kommt gleich", "wach nicht auf, daddy ist zuhause", "war auch zu Hause", "Mach auf, Papa ist zuhause", "Danny ist zu Hause", "mach auf, der Hund will ins Haus"]
NO = ["wake up, honey, dinner is ready", "daddy went home early", "wake up, daddy went home early", "wake up, buddy", "daddy's home", "wake up", "wake up, mommy's home", "don't wake up, daddy's home", "daddy's home, wake up",
      "джарвис папочка вернулся", "папочка вернулся", "просыпайся", "просыпайся бабочка вернулась", "просыпайся пора в школу", "просыпайся мама вернулась", "просыпайся папа вернулся", "папочка вернулся просыпайся", "просыпайся папочка зовёт завтракать"]


class Phrase(unittest.TestCase):
    def test_yes(self): self.assertEqual([s for s in YES if not hit(s)], [])
    def test_no(self): self.assertEqual([s for s in NO if hit(s)], [])
    def test_german(self):
        self.assertEqual([s for s in YES_DE if not (hit(s) and hit(s, "de"))], []); self.assertEqual([s for s in NO_DE if hit(s)], []); self.assertEqual([s for s in YES_DE if hit(s, "en") or hit(s, "ru")], [])
    def test_chosen_language(self):
        self.assertFalse(hit(YES[0], "ru")); self.assertFalse(hit(YES[-1], "en")); self.assertTrue(hit(YES[0], "en")); self.assertTrue(hit(YES[-1], "ru"))


if __name__ == "__main__": unittest.main()
