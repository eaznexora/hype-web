const mongoose = require('mongoose');

const siteSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    socialLinks: {
      instagram: { type: String, default: '', trim: true },
      facebook: { type: String, default: '', trim: true },
      tiktok: { type: String, default: '', trim: true },
      youtube: { type: String, default: '', trim: true },
    },
    homepageSeo: {
      title: { type: String, default: 'HYPE - Premium Streetwear & Sneakers', trim: true },
      metaDescription: {
        type: String,
        default: 'HYPE - Premium Streetwear & Sneakers. Shop the latest drops, oversized tees, hoodies, and exclusive sneakers.',
        trim: true,
      },
    },
  },
  {
    timestamps: true,
  }
);

siteSettingsSchema.statics.getSingleton = async function () {
  let doc = await this.findOne({ key: 'global' });
  if (!doc) {
    doc = await this.create({ key: 'global' });
  }
  return doc;
};

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);
