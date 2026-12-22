import { getMood, type MoodKey } from "@/lib/mood";
import ThemeColor from "@/components/ThemeColor";

/** Tints the whole app to match the plant: globals.css sets its colours from this marker. */
export default async function MoodTint() {
  let key: MoodKey = "new";
  try {
    key = (await getMood()).key;
  } catch (e) {
    console.error("Couldn't work out the mood", e); // colour only: never take a page down for it
  }
  return (
    <>
      <span hidden data-mood={key} />
      <ThemeColor mood={key} />
    </>
  );
}
