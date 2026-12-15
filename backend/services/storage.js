const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const config = require('../config/env');

const SAFE_FILENAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;

let s3Client = null;
let s3Api = null;

function isRemote() {
  return config.storageProvider === 's3';
}

function localPath(filename) {
  return path.join(config.uploadDir, filename);
}

function objectKey(filename) {
  return config.s3.prefix ? `${config.s3.prefix}/${filename}` : filename;
}

function isValidFilename(filename) {
  return (
    typeof filename === 'string' &&
    SAFE_FILENAME.test(filename) &&
    filename !== '.' &&
    filename !== '..'
  );
}

function getS3() {
  if (s3Client) return s3Client;
  // Load the SDK only when S3 is enabled, so local installs pay no startup cost.
  const sdk = require('@aws-sdk/client-s3');
  s3Api = {
    PutObjectCommand: sdk.PutObjectCommand,
    GetObjectCommand: sdk.GetObjectCommand,
    DeleteObjectCommand: sdk.DeleteObjectCommand,
  };
  s3Client = new sdk.S3Client({
    region: config.s3.region,
    endpoint: config.s3.endpoint || undefined,
    forcePathStyle: config.s3.forcePathStyle,
    credentials: {
      accessKeyId: config.s3.accessKeyId,
      secretAccessKey: config.s3.secretAccessKey,
    },
  });
  return s3Client;
}

function isNotFoundError(err) {
  return (
    err?.name === 'NoSuchKey' ||
    err?.name === 'NotFound' ||
    err?.$metadata?.httpStatusCode === 404
  );
}

function isRangeError(err) {
  return err?.name === 'InvalidRange' || err?.$metadata?.httpStatusCode === 416;
}

// Uploads arriving through Multer first land in this folder. With S3 they are
// moved to the bucket and the temporary copy is removed.
async function putFile(tempFilePath, filename, { mimeType, size }) {
  if (!isRemote()) return;
  const client = getS3();
  // One upload is at most MAX_FILE_SIZE_MB (25 MB), so a buffer keeps the
  // request compatible with every S3 provider without chunked transfer quirks.
  const body = await fsp.readFile(tempFilePath);
  await client.send(
    new s3Api.PutObjectCommand({
      Bucket: config.s3.bucket,
      Key: objectKey(filename),
      Body: body,
      ContentType: mimeType || 'application/octet-stream',
      ContentLength: body.length || size,
    })
  );
}

async function getObject(filename, range) {
  if (!isRemote()) return null;
  const client = getS3();
  const input = {
    Bucket: config.s3.bucket,
    Key: objectKey(filename),
  };
  if (range) input.Range = range;
  return client.send(new s3Api.GetObjectCommand(input));
}

async function deleteFile(filename) {
  if (!isRemote()) {
    await fsp.unlink(localPath(filename)).catch(() => {});
    return;
  }
  if (!isValidFilename(filename)) return;
  const client = getS3();
  await client.send(
    new s3Api.DeleteObjectCommand({
      Bucket: config.s3.bucket,
      Key: objectKey(filename),
    })
  );
}

module.exports = {
  isRemote,
  localPath,
  isValidFilename,
  isNotFoundError,
  isRangeError,
  putFile,
  getObject,
  deleteFile,
};
