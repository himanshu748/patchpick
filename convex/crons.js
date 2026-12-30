import {cronJobs,anyApi} from 'convex/server';
const jobs=cronJobs();
jobs.interval('Check public issues for changes',{minutes:15},anyApi.scan.tick,{});
export default jobs;
