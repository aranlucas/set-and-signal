/// <reference types="vite/client" />
interface MediaSources {
  image: unknown;
  gif: unknown;
}

export const media: MediaSources = {
  image: import.meta.env.VITE_IMG_BASE,
  gif: import.meta.env.VITE_GIF_BASE,
};
