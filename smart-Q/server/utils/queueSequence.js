import QueueToken from '../models/QueueToken.js';
import DailyQueueSequence from '../models/DailyQueueSequence.js';

const nextTokenNumber = async (serviceId, date) => {
  const counter = await DailyQueueSequence.findOne({ service: serviceId, date });
  if (!counter) {
    const lastToken = await QueueToken.findOne({ service: serviceId, date }).sort({ tokenNumber: -1 });
    try {
      await DailyQueueSequence.create({ service: serviceId, date, value: lastToken?.tokenNumber || 0 });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  const sequence = await DailyQueueSequence.findOneAndUpdate(
    { service: serviceId, date },
    { $inc: { value: 1 } },
    { returnDocument: 'after' }
  );
  if (!sequence) throw new Error('Could not allocate a queue token; please try again');
  return sequence.value;
};

export default nextTokenNumber;
