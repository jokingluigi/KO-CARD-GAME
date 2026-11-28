import { getAuthenticatedUser } from "../lib/auth";
import { createVisitorEventsRouter } from "../lib/visitor-events";
export default createVisitorEventsRouter(getAuthenticatedUser);
