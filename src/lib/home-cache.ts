import { revalidatePath, updateTag } from "next/cache";

export const HOME_CACHE_TAG = "public-home";

export function revalidateHome() {
  updateTag(HOME_CACHE_TAG);
  revalidatePath("/");
}
