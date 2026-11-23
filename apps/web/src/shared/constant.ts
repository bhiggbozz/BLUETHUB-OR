import element from "@/assets/svg/element-4.svg";
import Calendar from "@/assets/svg/calendar.svg";
// import message from "@/assets/svg/message.svg";
// import studentIcon from "@/assets/svg/student.svg";
// import coursesIcon from "@/assets/svg/courses.svg";
import logoutIcon from "@/assets/svg/logout.svg";
// import settingsIcon from "@/assets/svg/settings.svg";
import AssignmentIcon from "@/assets/svg/assignment.svg";
import registrationIcon from "@/assets/svg/registration.svg";
import libraryIcon from "@/assets/svg/library.svg";
// import teacherIcon from "@/assets/svg/teacher.svg";
// import MonitorPlayIcon from "@/assets/svg/monitor_play.svg";

export const navLink = [
  { name: "Dashboard", path: "/admin", icons: element },
  { name: "Analytics", path: "/admin/analytics", icons: element },
  { name: "Approvals", path: "/admin/approvals", icons: AssignmentIcon },
  { name: "Calendar", path: "/calendar", icons: Calendar },
  // { name: "Message", path: "/admin/message", icons: message },
];
export const other_menu_Link = [
  // { name: "Settings", path: "/admin/settings", icons: settingsIcon },
  { name: "Log Out", path: "#", icons: logoutIcon },
];

export const ACADEMICLINKS = [
  {
    name: "Registration",
    icons: registrationIcon,
    children: [
      { name: "Register admin", path: "/admin/registration/Admin" },
      { name: "Register Student", path: "/admin/registration/student" },
      { name: "Register Teacher", path: "/admin/registration/Teacher" },
      // { name: "Head Teacher", path: "/admin/registration/head-Teacher" },
      { name: "Register Subject", path: "/admin/registration/courses" },
      { name: "Register Class", path: "/admin/registration/class" },
    ],
  },
  // {
  //   name: "Student",
  //   path: "/admin/student",
  //   icons: studentIcon,
  //   children: [
  //     { name: "Register Student", path: "/admin/registration/student" },
  //   ],
  // },
  {
    name: "Library",
    path: "/admin/library",
    icons: libraryIcon,
    children: [
      { name: "Register Library", path: "/admin/registration/library" },
    ],
  },
  // {
  //   name: "Courses",
  //   path: "/admin/courses",
  //   icons: coursesIcon,
  //   children: [
  //     { name: "Register Courses", path: "/admin/registration/courses" },
  //   ],
  // },

  // {
  //   name: "Teachers",
  //   path: "/admin/teacher",
  //   icons: teacherIcon,
  //   children: [
  //     { name: "Register Teacher", path: "/admin/registration/Teacher" },
  //   ],
  // },
  // {
  //   name: "Class",
  //   path: "/admin/class",
  //   icons: classIconIcon,
  //   children: [{ name: "Register Class", path: "/admin/registration/class" }],
  // },
];
