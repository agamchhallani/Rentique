const cloudinary = require('cloudinary').v2;
const logger = require('../utils/logger');

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;
const cloudinaryUrl = process.env.CLOUDINARY_URL;

let isConfigured = false;

if (cloudinaryUrl && !cloudinaryUrl.includes('<your_api_key>')) {
  cloudinary.config({ url: cloudinaryUrl });
  isConfigured = true;
  logger.info('✅ Cloudinary configured via CLOUDINARY_URL');
} else if (cloudName && apiKey && apiSecret && !apiKey.includes('123456')) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true
  });
  isConfigured = true;
  logger.info(`✅ Cloudinary configured for cloud: ${cloudName}`);
} else {
  logger.warn('⚠️ Cloudinary API Key & Secret not yet configured in rentflow-secrets/.env.');
  logger.warn('👉 Inspection photos and signatures are stored as data URLs / local files.');
}

async function uploadImage(imageSource, folder = 'rentflow_contracts') {
  if (!isConfigured) {

    return imageSource;
  }

  try {
    const result = await cloudinary.uploader.upload(imageSource, {
      folder,
      resource_type: 'auto'
    });
    return result.secure_url;
  } catch (error) {
    logger.warn('Cloudinary upload warning:', error.message);
    return imageSource;
  }
}

module.exports = {
  cloudinary,
  uploadImage,
  isConfigured: () => isConfigured
};
