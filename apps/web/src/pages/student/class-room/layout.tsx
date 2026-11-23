import { Outlet, useOutletContext } from "react-router-dom";

/** The student shell owns the chrome (top bar, nav); this only forwards the outlet context. */
const ClassRoomlayout = () => {
  const context = useOutletContext();
  return <Outlet context={context} />;
};

export default ClassRoomlayout;
