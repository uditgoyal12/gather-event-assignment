import mongoose from 'mongoose';
import { connectDatabase } from './config.js';
import { hashPassword } from './auth.js';
import { Event, Organization } from './models.js';

const email = 'organizer@example.test';
const password = 'GatherDemo123!';

try {
  await connectDatabase();
  await Promise.all([Organization.init(), Event.init()]);
  const organization = await Organization.findOneAndUpdate({ email }, {
    $setOnInsert: { name: 'Studio North', email, phone: '+919876543210', description: 'Community events and workshops.',
      logo: '', passwordHash: await hashPassword(password) },
  }, { upsert: true, new: true });
  const now = Date.now();
  await Event.updateOne({ slug: 'studio-north-makers-meetup' }, { $setOnInsert: {
    owner: organization.id, name: 'Makers Meetup', slug: 'studio-north-makers-meetup',
    description: 'Meet local designers and developers for a hands-on evening of demos, chats, and sharing work in progress.',
    category: 'Community', starts: new Date(now + 7 * 86400000), ends: new Date(now + 7 * 86400000 + 7200000),
    mode: 'In person', venue: 'Studio North, Bengaluru', organizer: organization.name, contact: email,
    headline: 'An evening for makers', highlights: 'Live demos, conversations, and a hands-on activity.',
    color: '#244936', font: 'serif', layout: 'classic',
    sections: [{ id: 'schedule', title: 'Event Schedule', content: 'Doors open and welcome\nShow-and-tell demos\nHands-on activity and networking', image: '' }],
    fields: [{ id: 'interest', label: 'What brings you here?', type: 'dropdown', required: true, options: ['Design', 'Development', 'Community'] }],
    tickets: [{ id: 'general', name: 'General', capacity: 40, sold: 0 }, { id: 'student', name: 'Student', capacity: 20, sold: 0 }],
    limit: 50, opens: new Date(now - 86400000), closes: new Date(now + 7 * 86400000),
    status: 'published', closed: false, registered: 0, registrations: [],
  } }, { upsert: true });
  console.log('Demo account: %s / %s', email, password);
  console.log('Demo event: /event/studio-north-makers-meetup');
} catch (error) {
  console.error('Seed failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
