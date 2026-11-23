import { Outlet, useOutletContext } from "react-router-dom";

/** Pass-through: the subject list and subject pages each render their own header. */
const CourseIndex = () => {
  const context = useOutletContext();
  return <Outlet context={context} />;
};

export default CourseIndex;
