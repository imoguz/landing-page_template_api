"use strict";

const processImages = async ({ data, files, fileStorage }) => {
  if (!data || typeof data !== "object") return data;

  const processSingleImage = async (imageObj, fileField) => {
    const file = files.find((f) => f.fieldname === fileField);

    // add new file
    if (file) {
      try {
        const uploaded = await fileStorage.uploadFile(
          file.buffer,
          file.originalname,
          file.mimetype,
          true
        );
        return { url: uploaded.url || uploaded };
      } catch (err) {
        console.error(`Upload failed for ${fileField}`, err);
        return { url: null };
      }
    }

    // if UPLOAD_NEW and no file, return null
    if (imageObj?.url === "UPLOAD_NEW") {
      return { url: null };
    }

    // if explicit null, return null
    if (imageObj === null || imageObj?.url === null) {
      return { url: null };
    }

    // convert string URL to object
    if (typeof imageObj === "string") {
      return { url: imageObj };
    }

    // contains Object and URL
    if (imageObj && typeof imageObj === "object" && imageObj.url) {
      return imageObj;
    }

    return { url: null };
  };

  const result = JSON.parse(JSON.stringify(data));

  // Single image field
  const imageFields = Object.keys(result).filter(
    (key) => key.toLowerCase().includes("image") && result[key] !== undefined
  );

  for (const field of imageFields) {
    result[field] = await processSingleImage(result[field], field);
  }

  // Images in Array fields
  const arrayFields = Object.keys(result).filter(
    (key) =>
      Array.isArray(result[key]) &&
      result[key].some(
        (item) => item && typeof item === "object" && item.image !== undefined
      )
  );

  for (const field of arrayFields) {
    result[field] = await Promise.all(
      result[field].map(async (item, index) => {
        if (item && typeof item === "object" && item.image !== undefined) {
          const fileField = `${field}_${index}`;
          return {
            ...item,
            image: await processSingleImage(item.image, fileField),
          };
        }
        return item;
      })
    );
  }

  // Specific fields
  const specialFields = [
    "logo",
    "heroImage",
    "backgroundImage",
    "featureImage",
  ];
  for (const field of specialFields) {
    if (result[field] && result[field].url !== undefined) {
      result[field] = await processSingleImage(result[field], field);
    }
  }

  return result;
};

module.exports = { processImages };
