import type { SeedSpeakingMockTest, SeedSpeakingTopic } from "./types";
import { seedSpeakingMockTestList } from "./mock-tests";

import { p1Family } from "./p1-family";
import { p1Food } from "./p1-food";
import { p1Friends } from "./p1-friends";
import { p1Hobbies } from "./p1-hobbies";
import { p1Home } from "./p1-home";
import { p1Hometown } from "./p1-hometown";
import { p1Shopping } from "./p1-shopping";
import { p1Study } from "./p1-study";
import { p1Technology } from "./p1-technology";
import { p1Transport } from "./p1-transport";
import { p1Weather } from "./p1-weather";
import { p1Work } from "./p1-work";

import { p2AppYouUseDaily } from "./p2-app-you-use-daily";
import { p2DreamJob } from "./p2-dream-job";
import { p2FavouriteCafe } from "./p2-favourite-cafe";
import { p2FavouriteTeacher } from "./p2-favourite-teacher";
import { p2HelpfulNeighbour } from "./p2-helpful-neighbour";
import { p2ItemYouRepaired } from "./p2-item-you-repaired";
import { p2LearnedFromMistake } from "./p2-learned-from-mistake";
import { p2MeaningfulGift } from "./p2-meaningful-gift";
import { p2MemorableCelebration } from "./p2-memorable-celebration";
import { p2MemorableJourney } from "./p2-memorable-journey";
import { p2NewSkill } from "./p2-new-skill";
import { p2OutdoorActivity } from "./p2-outdoor-activity";
import { p2PersonWhoInspiresYou } from "./p2-person-who-inspires-you";
import { p2PlaceToVisit } from "./p2-place-to-visit";
import { p2PublicEvent } from "./p2-public-event";
import { p2QuietPlace } from "./p2-quiet-place";
import { p2SubjectYouEnjoyed } from "./p2-subject-you-enjoyed";
import { p2TeamProject } from "./p2-team-project";
import { p2TimeYouWereLate } from "./p2-time-you-were-late";
import { p2UsefulTechnology } from "./p2-useful-technology";

import { p3CareersAndWork } from "./p3-careers-and-work";
import { p3CityLifeAndNoise } from "./p3-city-life-and-noise";
import { p3CommunityAndNeighbours } from "./p3-community-and-neighbours";
import { p3GiftsAndConsumerism } from "./p3-gifts-and-consumerism";
import { p3LargePublicEvents } from "./p3-large-public-events";
import { p3LearningFromFailure } from "./p3-learning-from-failure";
import { p3LifelongLearning } from "./p3-lifelong-learning";
import { p3PublicSpaces } from "./p3-public-spaces";
import { p3RepairAndWaste } from "./p3-repair-and-waste";
import { p3RoleModels } from "./p3-role-models";
import { p3RoleOfTeachers } from "./p3-role-of-teachers";
import { p3SchoolCurriculum } from "./p3-school-curriculum";
import { p3ScreenTime } from "./p3-screen-time";
import { p3SportAndHealth } from "./p3-sport-and-health";
import { p3Teamwork } from "./p3-teamwork";
import { p3TechnologyAndSociety } from "./p3-technology-and-society";
import { p3TimeManagement } from "./p3-time-management";
import { p3Tourism } from "./p3-tourism";
import { p3TraditionsAndFestivals } from "./p3-traditions-and-festivals";
import { p3TravelAndCulture } from "./p3-travel-and-culture";

export const seedSpeakingTopics: SeedSpeakingTopic[] = [
  p1Family,
  p1Food,
  p1Friends,
  p1Hobbies,
  p1Home,
  p1Hometown,
  p1Shopping,
  p1Study,
  p1Technology,
  p1Transport,
  p1Weather,
  p1Work,
  p2AppYouUseDaily,
  p2DreamJob,
  p2FavouriteCafe,
  p2FavouriteTeacher,
  p2HelpfulNeighbour,
  p2ItemYouRepaired,
  p2LearnedFromMistake,
  p2MeaningfulGift,
  p2MemorableCelebration,
  p2MemorableJourney,
  p2NewSkill,
  p2OutdoorActivity,
  p2PersonWhoInspiresYou,
  p2PlaceToVisit,
  p2PublicEvent,
  p2QuietPlace,
  p2SubjectYouEnjoyed,
  p2TeamProject,
  p2TimeYouWereLate,
  p2UsefulTechnology,
  p3CareersAndWork,
  p3CityLifeAndNoise,
  p3CommunityAndNeighbours,
  p3GiftsAndConsumerism,
  p3LargePublicEvents,
  p3LearningFromFailure,
  p3LifelongLearning,
  p3PublicSpaces,
  p3RepairAndWaste,
  p3RoleModels,
  p3RoleOfTeachers,
  p3SchoolCurriculum,
  p3ScreenTime,
  p3SportAndHealth,
  p3Teamwork,
  p3TechnologyAndSociety,
  p3TimeManagement,
  p3Tourism,
  p3TraditionsAndFestivals,
  p3TravelAndCulture,
];

export const seedSpeakingMockTests: SeedSpeakingMockTest[] = seedSpeakingMockTestList;
