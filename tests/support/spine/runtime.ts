import {
  AtlasAttachmentLoader,
  MeshAttachment,
  RegionAttachment,
  SkeletonJson,
  type Skin,
  TextureAtlas,
  TextureRegion,
} from '@esotericsoftware/spine-core';

// Test through the upstream reader, without a DOM, graphics device or
// second set of interpolators in the tests. Only the pixels are omitted.
class Attachments extends AtlasAttachmentLoader {
  override newRegionAttachment(_skin: Skin, name: string, path: string) {
    const image = new RegionAttachment(name, path);
    const region = new TextureRegion();
    region.width = region.originalWidth = 80;
    region.height = region.originalHeight = 80;
    image.region = region;
    return image;
  }
  override newMeshAttachment(_skin: Skin, name: string, path: string) {
    return new MeshAttachment(name, path);
  }
}

/** Read the exact exported skeleton without allocating GPU resources. */
export function spineReader() {
  return new SkeletonJson(new Attachments(new TextureAtlas('')));
}
