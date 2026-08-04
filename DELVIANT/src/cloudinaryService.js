/**
 * DELVIANT/src/cloudinaryService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Cloudinary upload service for audio/video files.
 * Handles file uploads from Discord attachments and URL downloads.
 */

"use strict";

const axios = require("axios");
const crypto = require("crypto");
const FormData = require("form-data");

// ── Configuration ─────────────────────────────────────────────────────────────

const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY || "126723888626186";
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET || "UymeID6YvnqED60LlVzRlTDyOGU";

const UPLOAD_ENDPOINT = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/upload`;

// Supported file types
const SUPPORTED_AUDIO = [".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac"];
const SUPPORTED_VIDEO = [".mp4", ".mov", ".avi", ".webm", ".mkv"];
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB

// ── Helper Functions ──────────────────────────────────────────────────────────

/**
 * Generate Cloudinary signature for authenticated uploads.
 * @param {Object} params - Upload parameters to sign
 * @returns {string} - SHA-1 signature
 */
function generateSignature(params) {
  const sortedParams = Object.keys(params)
    .filter(key => key !== 'api_key' && key !== 'resource_type')
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join('&');

  return crypto
    .createHash('sha1')
    .update(sortedParams + CLOUDINARY_API_SECRET)
    .digest('hex');
}

/**
 * Determine resource type based on file extension.
 * @param {string} filename
 * @returns {'video'|'raw'|null}
 */
function getResourceType(filename) {
  const ext = filename.toLowerCase().match(/\.[^.]+$/)?.[0];
  
  if (SUPPORTED_AUDIO.includes(ext)) {
    return 'video'; // Cloudinary treats audio as video
  }
  if (SUPPORTED_VIDEO.includes(ext)) {
    return 'video';
  }
  return null;
}

/**
 * Check if file size is within limits.
 * @param {number} size - File size in bytes
 * @returns {boolean}
 */
function isValidFileSize(size) {
  return size > 0 && size <= MAX_FILE_SIZE;
}

// ── Upload Functions ──────────────────────────────────────────────────────────

/**
 * Upload a file to Cloudinary from a URL or Buffer.
 * @param {Object} options
 * @param {string} [options.url] - URL to download and upload
 * @param {Buffer} [options.buffer] - File buffer to upload
 * @param {string} options.filename - Original filename (for type detection)
 * @param {string} [options.folder='delviant'] - Cloudinary folder
 * @param {string} [options.publicId] - Custom public ID
 * @returns {Promise<Object>} - Upload result with URL and metadata
 */
async function uploadFile({ url, buffer, filename, folder = 'delviant', publicId }) {
  // Validate configuration
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary credentials not configured. Check .env file.');
  }

  // Determine resource type
  const resourceType = getResourceType(filename);
  if (!resourceType) {
    throw new Error(`Unsupported file type. Supported: ${[...SUPPORTED_AUDIO, ...SUPPORTED_VIDEO].join(', ')}`);
  }

  // Prepare upload parameters
  const timestamp = Math.floor(Date.now() / 1000);
  const uploadParams = {
    timestamp,
    folder,
    resource_type: resourceType,
  };

  if (publicId) {
    uploadParams.public_id = publicId;
  }

  // Generate signature
  const signature = generateSignature(uploadParams);

  // Create form data
  const formData = new FormData();
  
  if (url) {
    formData.append('file', url);
  } else if (buffer) {
    formData.append('file', buffer, { filename });
  } else {
    throw new Error('Either url or buffer must be provided');
  }

  formData.append('api_key', CLOUDINARY_API_KEY);
  formData.append('timestamp', timestamp);
  formData.append('signature', signature);
  formData.append('folder', folder);
  
  if (publicId) {
    formData.append('public_id', publicId);
  }

  // Upload to Cloudinary
  try {
    const response = await axios.post(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`,
      formData,
      {
        headers: formData.getHeaders(),
        maxContentLength: MAX_FILE_SIZE,
        maxBodyLength: MAX_FILE_SIZE,
      }
    );

    // Return optimized URL for better compression and format delivery
    return {
      url: optimizeCloudinaryUrl(response.data.secure_url),
      publicId: response.data.public_id,
      format: response.data.format,
      resourceType: response.data.resource_type,
      duration: response.data.duration,
      bytes: response.data.bytes,
      createdAt: response.data.created_at,
    };
  } catch (error) {
    if (error.response?.data) {
      throw new Error(`Cloudinary upload failed: ${error.response.data.error?.message || JSON.stringify(error.response.data)}`);
    }
    throw new Error(`Cloudinary upload failed: ${error.message}`);
  }
}

/**
 * Upload a file from a Discord attachment.
 * @param {import('discord.js').Attachment} attachment - Discord attachment object
 * @param {Object} [options] - Upload options
 * @returns {Promise<Object>} - Upload result
 */
async function uploadFromAttachment(attachment, options = {}) {
  // Validate file size
  if (!isValidFileSize(attachment.size)) {
    throw new Error(`File size must be between 0 and ${MAX_FILE_SIZE / 1024 / 1024} MB`);
  }

  // Download attachment
  let buffer;
  try {
    const response = await axios.get(attachment.url, {
      responseType: 'arraybuffer',
      maxContentLength: MAX_FILE_SIZE,
    });
    buffer = Buffer.from(response.data);
  } catch (error) {
    throw new Error(`Failed to download attachment: ${error.message}`);
  }

  // Upload to Cloudinary
  return uploadFile({
    buffer,
    filename: attachment.name,
    ...options,
  });
}

/**
 * Upload a file from an external URL.
 * @param {string} url - File URL
 * @param {string} filename - Filename for type detection
 * @param {Object} [options] - Upload options
 * @returns {Promise<Object>} - Upload result
 */
async function uploadFromUrl(url, filename, options = {}) {
  // Let Cloudinary handle the download directly (more efficient)
  return uploadFile({
    url,
    filename,
    ...options,
  });
}

/**
 * Delete a file from Cloudinary.
 * @param {string} publicId - Cloudinary public ID
 * @param {string} [resourceType='video'] - Resource type
 * @returns {Promise<Object>} - Deletion result
 */
async function deleteFile(publicId, resourceType = 'video') {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = generateSignature({
    public_id: publicId,
    timestamp,
  });

  try {
    const response = await axios.post(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${resourceType}/destroy`,
      {
        public_id: publicId,
        api_key: CLOUDINARY_API_KEY,
        timestamp,
        signature,
      }
    );

    return response.data;
  } catch (error) {
    throw new Error(`Failed to delete file: ${error.message}`);
  }
}

/**
 * Optimize a Cloudinary URL with automatic format and quality transformations.
 * Adds f_auto,q_auto,w_1280 to reduce file size by 30-50% with minimal quality loss.
 * 
 * Transformations applied:
 * - f_auto: Automatic format selection (WebM, MP4, etc.)
 * - q_auto: Smart quality compression (30-50% size reduction)
 * - w_1280: Cap width at 1280px (720p equivalent, perfect for music videos)
 * 
 * @param {string} url - Raw Cloudinary URL
 * @param {Object} [options] - Optimization options
 * @param {boolean} [options.capResolution=true] - Apply 1280px width cap
 * @returns {string} - Optimized URL with transformations
 */
function optimizeCloudinaryUrl(url, options = {}) {
  const { capResolution = true } = options;

  // Only process Cloudinary URLs
  if (!url || !url.includes('cloudinary.com')) {
    return url;
  }

  // Build transformation string
  let transformations = 'f_auto,q_auto';
  if (capResolution) {
    transformations += ',w_1280'; // Cap at 1280px width (720p equivalent)
  }

  // If already has transformations, check if they need updating
  if (url.includes('/upload/')) {
    const hasTransformations = url.match(/\/upload\/([^\/]+)\//);
    if (hasTransformations && hasTransformations[1].includes('f_auto')) {
      // Already has some form of optimization, return as-is to avoid conflicts
      return url;
    }
  }

  // Insert transformations after /upload/ and before the filename/public_id
  return url.replace('/upload/', `/upload/${transformations}/`);
}

/**
 * Get formatted URL for video/audio playback.
 * @param {string} publicId - Cloudinary public ID
 * @param {Object} [options] - Transformation options
 * @returns {string} - Formatted URL
 */
function getPlaybackUrl(publicId, options = {}) {
  const {
    quality = 'auto',
    format = 'auto',
  } = options;

  return `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/video/upload/q_${quality}/f_${format}/${publicId}`;
}

// ── Exports ───────────────────────────────────────────────────────────────────

module.exports = {
  uploadFile,
  uploadFromAttachment,
  uploadFromUrl,
  deleteFile,
  getPlaybackUrl,
  optimizeCloudinaryUrl,
  isValidFileSize,
  getResourceType,
  SUPPORTED_AUDIO,
  SUPPORTED_VIDEO,
  MAX_FILE_SIZE,
};
