const mongoose = require('mongoose');

function applySchemaOptions(schema, extraTransform) {
  const transform = (_doc, ret) => {
    if (ret._id) {
      ret.id = ret._id.toString();
      delete ret._id;
    }
    delete ret.__v;
    if (typeof extraTransform === 'function') {
      extraTransform(ret);
    }
    return ret;
  };

  schema.set('toJSON', { virtuals: true, transform });
  schema.set('toObject', { virtuals: true, transform });
  return schema;
}

function isValidObjectId(id) {
  return typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id);
}

module.exports = {
  applySchemaOptions,
  isValidObjectId,
};
