import ClassviewAll from "./class-view-all";


export interface Classroom {
  id: string;
  name: string;
  noOfStudents: number;
  isActive: boolean;
  creationDate: string;
  modifiedDate: string;
}


/**
 * /admin/registration/class — the class list owns its own loading, empty and
 * error states, so this route renders it directly (it used to fetch the same
 * list first just to pick between an empty screen and the list).
 */
const ClassRegistration = () => <ClassviewAll />;

export default ClassRegistration;
