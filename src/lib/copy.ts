import { toast } from "sonner";

/** Copies text and says so. Answers false after telling the person it didn't work. */
export const copyText = async (text: string, said: string) => {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    toast.error("Your browser blocked copying. Check its clipboard permission and try again.");
    return false;
  }
  toast(said);
  return true;
};
