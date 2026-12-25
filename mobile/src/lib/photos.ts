import { File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { ApiFailure, uploadDocument } from "./api";
import { photoPdf } from "./photo-pdf";

/** The most pages Sarvam reads in one go, so a set of photos is ready quickly. */
export const MAX_PHOTOS = 20;
/** Sharp enough to read small print, and small enough to send on mobile data. */
const LONGEST_SIDE = 2000;

export interface Photo {
  uri: string;
  width: number;
  height: number;
}

/** Returns nothing when the person changes their mind. */
export async function takePhoto(): Promise<Photo[]> {
  if (Platform.OS !== "web" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    throw new ApiFailure("no_camera", "ReadQuest can't use the camera. Allow it in your phone's settings, or choose photos you already have.");
  }
  return prepare(await ImagePicker.launchCameraAsync({ mediaTypes: "images", quality: 1 }));
}
export const choosePhotos = async (room: number): Promise<Photo[]> =>
  (await prepare(await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images", quality: 1, allowsMultipleSelection: true, orderedSelection: true, selectionLimit: room }))).slice(0, room);

async function prepare(picked: ImagePicker.ImagePickerResult): Promise<Photo[]> {
  const photos: Photo[] = [];
  // One at a time, because several full-size photos in memory can crash an older phone.
  for (const { uri, width, height } of picked.assets ?? []) {
    const job = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > LONGEST_SIDE) job.resize(width >= height ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE });
    const saved = await (await job.renderAsync()).saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    photos.push({ uri: saved.uri, width: saved.width, height: saved.height });
  }
  return photos;
}

/** Turns the photos into one PDF, a page each, and sends it like any other book. */
export async function uploadPhotos(photos: Photo[], name: string, language?: string): Promise<string> {
  const pages: Uint8Array[] = [];
  for (const photo of photos) pages.push(Platform.OS === "web" ? new Uint8Array(await (await fetch(photo.uri)).arrayBuffer()) : await new File(photo.uri).bytes());
  const bytes = photoPdf(pages);
  const file = { name: `${name.replace(/[\\/]/g, " ").trim() || "My pages"}.pdf`, size: bytes.length, language };
  if (Platform.OS === "web") {
    const uri = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    return uploadDocument({ ...file, uri }).finally(() => URL.revokeObjectURL(uri));
  }
  const saved = new File(Paths.cache, `pages-${Date.now()}.pdf`);
  try {
    await saved.write(bytes);
    return await uploadDocument({ ...file, uri: saved.uri });
  } finally {
    if (saved.exists) saved.delete();
  }
}
