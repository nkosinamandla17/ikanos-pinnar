/** Whether this phone can put things on the real ground: an Android phone with AR in Chrome */
export const arSupported = async () => {
  try {
    return (await navigator.xr?.isSessionSupported("immersive-ar")) ?? false;
  } catch {
    return false;
  }
};

/** iPhones and iPads open a 3D file in their own viewer, which puts it on the ground at its real size */
export const quickLook = () => {
  try {
    return document.createElement("a").relList.supports("ar");
  } catch {
    return false;
  }
};
