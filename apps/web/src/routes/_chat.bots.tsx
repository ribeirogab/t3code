import { createFileRoute } from "@tanstack/react-router";

import { BotsPage } from "../fork/BotsPage";

export const Route = createFileRoute("/_chat/bots")({ component: BotsPage });
