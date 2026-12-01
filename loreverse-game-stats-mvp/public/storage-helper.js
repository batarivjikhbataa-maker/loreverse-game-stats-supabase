(root => {
  const GAME_ASSETS_BUCKET = "game-assets";
  const MAX_ASSET_BYTES = 5 * 1024 * 1024;
  const ALLOWED_MIME_TO_EXT = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
  };

  function validateAndBuildAssetPath(userId, folder, file) {
    if (!userId || typeof userId !== "string") {
      throw new Error("Зураг хуулахын тулд Supabase-д нэвтэрсэн байх шаардлагатай");
    }
    if (folder !== "avatars" && folder !== "listings") {
      throw new Error("Зургийн хавтас буруу байна");
    }
    if (!file) {
      throw new Error("Зургийн файл сонгогдоогүй байна");
    }
    const ext = ALLOWED_MIME_TO_EXT[String(file.type || "").toLowerCase()];
    if (!ext) {
      throw new Error("Зөвхөн PNG, JPG, WEBP төрлийн зураг зөвшөөрөгдөнө.");
    }
    if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_ASSET_BYTES) {
      throw new Error("Зургийн хэмжээ 5MB-аас хэтрэхгүй байх ёстой.");
    }
    return `${userId}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  }

  function mapStorageUploadError(error) {
    const msg = String(error?.message || error?.error || "");
    const status = String(error?.statusCode ?? error?.status ?? "");

    if (/bucket not found/i.test(msg) || status === "404") {
      return `Зураг хадгалах '${GAME_ASSETS_BUCKET}' Storage bucket Supabase дээр хараахан үүсээгүй байна. Та зураг сонгохгүйгээр эсвэл HTTPS зургийн URL оруулаад хадгалах боломжтой.`;
    }
    if (/row-level security|permission|unauthorized|forbidden|policy/i.test(msg) || status === "403") {
      return "Зөвхөн өөрийн бүртгэлийн хавтсанд зураг байршуулах эрхтэй. Дахин нэвтэрч оролдоно уу.";
    }
    if (/exceeded the maximum allowed size|payload too large/i.test(msg) || status === "413") {
      return "Зургийн хэмжээ 5MB-аас их байна.";
    }
    if (/mime type/i.test(msg)) {
      return "Зөвхөн PNG, JPG, WEBP төрлийн зураг зөвшөөрөгдөнө.";
    }
    return "Зураг байршуулахад алдаа гарлаа: " + (msg || "Тодорхойгүй алдаа");
  }

  async function uploadAssetToStorage(supabaseClient, userId, folder, file) {
    if (!supabaseClient || !userId) {
      throw new Error("Зураг хуулахын тулд Supabase-д нэвтэрсэн байх шаардлагатай");
    }
    const objectPath = validateAndBuildAssetPath(userId, folder, file);
    const bucket = supabaseClient.storage.from(GAME_ASSETS_BUCKET);
    const { error } = await bucket.upload(objectPath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type
    });
    if (error) {
      throw new Error(mapStorageUploadError(error));
    }
    const { data } = bucket.getPublicUrl(objectPath);
    return data.publicUrl;
  }

  root.LoreverseStorage = {
    GAME_ASSETS_BUCKET,
    MAX_ASSET_BYTES,
    ALLOWED_MIME_TO_EXT,
    validateAndBuildAssetPath,
    mapStorageUploadError,
    uploadAssetToStorage
  };
})(typeof window !== "undefined" ? window : globalThis);
