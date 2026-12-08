import mongoose from 'mongoose';

const { Schema } = mongoose;
const embedded = { _id: false };
const organizationSchema = new Schema({
  disabled: { type: Boolean, default: false },
  name: String, email: { type: String, unique: true }, phone: String,
  description: String, logo: String, passwordHash: { type: String, select: false },
}, { timestamps: true });
const ticket = new Schema({ id: String, name: String, capacity: Number, sold: Number }, embedded);
const registration = new Schema({
  id: String, receipt: String, ticketId: String, name: String, email: String,
  phone: String, answers: [{ _id: false, label: String, value: Schema.Types.Mixed }],
  createdAt: Date,
}, embedded);
const eventSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  slug: { type: String, unique: true },
  name: String, description: String, category: String, starts: Date, ends: Date,
  mode: String, venue: String, organizer: String, contact: String,
  banner: String, logo: String, headline: String, highlights: String,
  color: String, font: String, layout: String,
  sections: [{ _id: false, id: String, title: String, content: String, image: String }],
  fields: [{ _id: false, id: String, label: String, type: { type: String }, required: Boolean, options: [String] }],
  tickets: [ticket], limit: Number, opens: Date, closes: Date,
  status: { type: String, enum: ['draft', 'published', 'cancelled'], default: 'draft' },
  closed: { type: Boolean, default: false },
  moderated: { type: Boolean, default: false },
  registered: { type: Number, default: 0 },
  registrations: { type: [registration], select: false },
}, { timestamps: true });

export const Organization = mongoose.model('Organization', organizationSchema);
export const Event = mongoose.model('Event', eventSchema);
export const Media = mongoose.model('Media', new Schema({
  _id: String, contentType: String, contents: Buffer,
}, { timestamps: true }));
