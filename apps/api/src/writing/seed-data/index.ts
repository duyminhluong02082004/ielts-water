import type { SeedWritingTask } from "./types";
import { taskT1BarChartExerciseByAgeTwoCountries } from "./task-t1-bar-chart-exercise-by-age-two-countries";
import { taskT1BarChartLeisureHoursByAge } from "./task-t1-bar-chart-leisure-hours-by-age";
import { taskT1BarChartRecyclingByMaterialTwoCities } from "./task-t1-bar-chart-recycling-by-material-two-cities";
import { taskT1LineGraphInternetAccessByAge } from "./task-t1-line-graph-internet-access-by-age";
import { taskT1LineGraphTouristArrivalsThreeDestinations } from "./task-t1-line-graph-tourist-arrivals-three-destinations";
import { taskT1LineGraphVoterTurnoutByAge } from "./task-t1-line-graph-voter-turnout-by-age";
import { taskT1MapCoastalVillageTourismDevelopment } from "./task-t1-map-coastal-village-tourism-development";
import { taskT1MapTownCentreDevelopment } from "./task-t1-map-town-centre-development";
import { taskT1MixedGovernmentEducationSpending } from "./task-t1-mixed-government-education-spending";
import { taskT1PieChartSmartphoneScreenTimeByActivity } from "./task-t1-pie-chart-smartphone-screen-time-by-activity";
import { taskT1PieChartUniversityStudentsByFieldOfStudy } from "./task-t1-pie-chart-university-students-by-field-of-study";
import { taskT1ProcessMakingAWoodenPencil } from "./task-t1-process-making-a-wooden-pencil";
import { taskT1ProcessRecyclingGlassBottles } from "./task-t1-process-recycling-glass-bottles";
import { taskT1TableDailySugarIntakeByAgeGroup } from "./task-t1-table-daily-sugar-intake-by-age-group";
import { taskT1TableInternationalStudents } from "./task-t1-table-international-students";
import { taskT2AdvantageDisadvantageFourDayWorkWeek } from "./task-t2-advantage-disadvantage-four-day-work-week";
import { taskT2AdvantageDisadvantageGapYear } from "./task-t2-advantage-disadvantage-gap-year";
import { taskT2AdvantageDisadvantageLanguageApps } from "./task-t2-advantage-disadvantage-language-apps";
import { taskT2AdvantageDisadvantageOnlineGroceryShopping } from "./task-t2-advantage-disadvantage-online-grocery-shopping";
import { taskT2AdvantageDisadvantageVerticalFarmingCities } from "./task-t2-advantage-disadvantage-vertical-farming-cities";
import { taskT2DiscussionCityCentreSkyscrapers } from "./task-t2-discussion-city-centre-skyscrapers";
import { taskT2DiscussionGrandparentsChildcare } from "./task-t2-discussion-grandparents-childcare";
import { taskT2DiscussionPlasticPackaging } from "./task-t2-discussion-plastic-packaging";
import { taskT2DiscussionPublicGymFunding } from "./task-t2-discussion-public-gym-funding";
import { taskT2DiscussionPurposeOfUniversity } from "./task-t2-discussion-purpose-of-university";
import { taskT2OpinionChooseWhereToWork } from "./task-t2-opinion-choose-where-to-work";
import { taskT2OpinionGovernmentArtsFunding } from "./task-t2-opinion-government-arts-funding";
import { taskT2OpinionHomeworkAbolition } from "./task-t2-opinion-homework-abolition";
import { taskT2OpinionSocialMediaRegulation } from "./task-t2-opinion-social-media-regulation";
import { taskT2OpinionTouristEntryFee } from "./task-t2-opinion-tourist-entry-fee";
import { taskT2ProblemSolutionTeenSmartphoneOverreliance } from "./task-t2-problem-solution-teen-smartphone-overreliance";
import { taskT2ProblemSolutionUrbanTrafficCongestion } from "./task-t2-problem-solution-urban-traffic-congestion";
import { taskT2ProblemSolutionUrbanTraffic } from "./task-t2-problem-solution-urban-traffic";
import { taskT2ProblemSolutionWorkplaceBurnout } from "./task-t2-problem-solution-workplace-burnout";
import { taskT2ProblemSolutionYoungAdultsHousingCost } from "./task-t2-problem-solution-young-adults-housing-cost";
import { taskT2TwoPartDecliningHandwritingSkills } from "./task-t2-two-part-declining-handwriting-skills";
import { taskT2TwoPartGrandparentsRaisingGrandchildren } from "./task-t2-two-part-grandparents-raising-grandchildren";
import { taskT2TwoPartLivingAlone } from "./task-t2-two-part-living-alone";
import { taskT2TwoPartRisingSleepDeprivation } from "./task-t2-two-part-rising-sleep-deprivation";
import { taskT2TwoPartTouristsOutnumberingResidents } from "./task-t2-two-part-tourists-outnumbering-residents";

// One entry per authored task. seed-writing.ts iterates this array — a new
// task is a new file plus one line here, nothing else.
export const seedWritingTasks: SeedWritingTask[] = [
  taskT1BarChartExerciseByAgeTwoCountries,
  taskT1BarChartLeisureHoursByAge,
  taskT1BarChartRecyclingByMaterialTwoCities,
  taskT1LineGraphInternetAccessByAge,
  taskT1LineGraphTouristArrivalsThreeDestinations,
  taskT1LineGraphVoterTurnoutByAge,
  taskT1MapCoastalVillageTourismDevelopment,
  taskT1MapTownCentreDevelopment,
  taskT1MixedGovernmentEducationSpending,
  taskT1PieChartSmartphoneScreenTimeByActivity,
  taskT1PieChartUniversityStudentsByFieldOfStudy,
  taskT1ProcessMakingAWoodenPencil,
  taskT1ProcessRecyclingGlassBottles,
  taskT1TableDailySugarIntakeByAgeGroup,
  taskT1TableInternationalStudents,
  taskT2AdvantageDisadvantageFourDayWorkWeek,
  taskT2AdvantageDisadvantageGapYear,
  taskT2AdvantageDisadvantageLanguageApps,
  taskT2AdvantageDisadvantageOnlineGroceryShopping,
  taskT2AdvantageDisadvantageVerticalFarmingCities,
  taskT2DiscussionCityCentreSkyscrapers,
  taskT2DiscussionGrandparentsChildcare,
  taskT2DiscussionPlasticPackaging,
  taskT2DiscussionPublicGymFunding,
  taskT2DiscussionPurposeOfUniversity,
  taskT2OpinionChooseWhereToWork,
  taskT2OpinionGovernmentArtsFunding,
  taskT2OpinionHomeworkAbolition,
  taskT2OpinionSocialMediaRegulation,
  taskT2OpinionTouristEntryFee,
  taskT2ProblemSolutionTeenSmartphoneOverreliance,
  taskT2ProblemSolutionUrbanTrafficCongestion,
  taskT2ProblemSolutionUrbanTraffic,
  taskT2ProblemSolutionWorkplaceBurnout,
  taskT2ProblemSolutionYoungAdultsHousingCost,
  taskT2TwoPartDecliningHandwritingSkills,
  taskT2TwoPartGrandparentsRaisingGrandchildren,
  taskT2TwoPartLivingAlone,
  taskT2TwoPartRisingSleepDeprivation,
  taskT2TwoPartTouristsOutnumberingResidents,
];
