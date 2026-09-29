import type { SeedListeningTest } from "./types";
import { test01CommunityCentreEnrolment } from "./test-01-community-centre-enrolment";
import { test02StudentHousingApplication } from "./test-02-student-housing-application";
import { test03AirportTransferBooking } from "./test-03-airport-transfer-booking";
import { test04UniversityCourseEnquiry } from "./test-04-university-course-enquiry";
import { test05GraduateJobFairEnquiry } from "./test-05-graduate-job-fair-enquiry";
import { test06LibraryTechOrientation } from "./test-06-library-tech-orientation";
import { test07CommunityRecyclingScheme } from "./test-07-community-recycling-scheme";
import { test08CityMuseumTourBooking } from "./test-08-city-museum-tour-booking";
import { test09ClinicAppointmentEnquiry } from "./test-09-clinic-appointment-enquiry";
import { test10CampusShuttleService } from "./test-10-campus-shuttle-service";

// One entry per authored test. seed-listening.ts iterates this array — a new
// test is a new file plus one line here, nothing else.
export const seedListeningTests: SeedListeningTest[] = [
  test01CommunityCentreEnrolment,
  test02StudentHousingApplication,
  test03AirportTransferBooking,
  test04UniversityCourseEnquiry,
  test05GraduateJobFairEnquiry,
  test06LibraryTechOrientation,
  test07CommunityRecyclingScheme,
  test08CityMuseumTourBooking,
  test09ClinicAppointmentEnquiry,
  test10CampusShuttleService,
];
