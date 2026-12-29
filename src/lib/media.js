// Where every picture, sound and document lives (public/media). This is the only place in the
// source that spells a media path; index.html's three preloads are the one exception, and a unit
// test keeps them in step with these.
//
//   desktop/      the wide film's six paintings (1672×941) and their small-screen copies
//   mobile/       the Pocket Cut's seven portrait paintings
//   transitions/  paintings that join two chapters, numbered by the chapter they lead out of
//   characters/   the figure, apart from any background
//   projects/     screenshots of real work
//   audio/        the film leader and the score
//   documents/    the résumé
//   3d/           the real-time world of chapters 01 → 02: two GLBs (full, and a lighter one for
//                 phones), where its rocks and plants stand, and the study's projection painting.
//                 Exported from 3d/observatory (the Blender scene itself is never deployed)
const ROOT = "/media";

export const media = {
  desktop: (name, small = false) => `${ROOT}/desktop/${name}${small ? "-small" : ""}.webp`,
  mobile: (name) => `${ROOT}/mobile/${name}.webp`,
  transition: (name) => `${ROOT}/transitions/${name}.webp`,
  character: (file) => `${ROOT}/characters/${file}`,
  project: (name) => `${ROOT}/projects/${name}.webp`,
  audio: (name) => `${ROOT}/audio/${name}.mp3`,
  document: (file) => `${ROOT}/documents/${file}`,
  world3d: (file) => `${ROOT}/3d/${file}`,
};

export const RESUME = media.document("anshuman-nigam-resume.pdf");
