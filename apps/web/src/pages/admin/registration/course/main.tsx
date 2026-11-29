import ViewAllSubject from "./class/view-all-subject";

export interface Subject {
  id: string;
  name: string;
  description: string | null;
  classCategory: number;
  classCategoryName: string;
  subjectCategory: number;
  subjectCategoryName: "Major" | "Minor";
  isActive: boolean;
  creationDate: string;
  modifiedDate: string;
}

/**
 * /admin/registration/courses — the subject list owns its own loading, empty
 * and error states, so this route renders it directly.
 */
const CoursesMain = () => <ViewAllSubject />;

export default CoursesMain;
