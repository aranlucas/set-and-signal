import { isoOf } from "@/shared/lib/dates";
import type { weekOverview } from "../data/training-overview";
import { count as plural, workoutDate } from "../domain/format";
import { mondayWeekStart } from "../domain/calendar";
import { Column, Row, Text, useMaterialColors } from "./compose";
import { background, clickable, fillMaxWidth, padding, semantics, weight } from "./layout";
import { roundedClip } from "./modifiers";
import { Caption } from "./ui";
import { type Session } from "../domain/workout";

interface WeekStripProps {
  history: Session[];
  today: Date;
  week?: ReturnType<typeof weekOverview>;
  account?: boolean;
  onDay: (iso: string) => void;
}

export function WeekStrip({ history, today, week, account, onDay }: WeekStripProps) {
  const c = useMaterialColors();

  const days = (() => {
    const monday = mondayWeekStart(today);

    const result = Array.from({ length: 7 }, (_, i) => {
      const date = new Date(monday);
      date.setDate(date.getDate() + i);
      const end = new Date(date);
      end.setDate(end.getDate() + 1);

      return {
        date,
        end,
        count: week?.days[i].completed ?? 0,
        planned: week?.days[i].planned ?? 0,
      };
    });

    // Signed-in account history already contains synced 5×5 workouts.
    if (account) {
      return result;
    }

    for (const session of history) {
      if (
        session.finishedAt === null ||
        session.finishedAt > +today ||
        session.finishedAt < +monday ||
        session.finishedAt >= +result[6].end
      ) {
        continue;
      }

      const day = (new Date(session.finishedAt).getDay() + 6) % 7;
      result[day].count++;
    }

    return result;
  })();

  const completed = days.reduce((n, d) => n + d.count, 0);
  const planned = days.reduce((n, d) => n + d.planned, 0);

  return (
    <Column verticalArrangement={{ spacedBy: 12 }}>
      <Row modifiers={[fillMaxWidth()]} horizontalArrangement="spaceBetween">
        <Text style={{ typography: "titleMedium", fontWeight: "600" }}>This week</Text>
        <Caption>{plural(completed, "workout")}</Caption>
      </Row>
      <Row modifiers={[fillMaxWidth()]} horizontalArrangement={{ spacedBy: 6 }}>
        {days.map(({ date, count, planned: scheduled }, i) => {
          const isToday = date.toDateString() === today.toDateString();

          return (
            <Column
              key={date.getTime()}
              modifiers={[
                weight(1),
                roundedClip(12),
                clickable(() => onDay(isoOf(date))),
                semantics({
                  contentDescription: `Open schedule for ${workoutDate(+date)}, ${scheduled} planned, ${count} completed`,
                }),
                background(
                  isToday ? c.primary : count || scheduled ? c.primaryContainer : c.background,
                ),
                padding(2, 8, 2, 8),
              ]}
              horizontalAlignment="center"
              verticalArrangement={{ spacedBy: 4 }}
            >
              <Text
                color={isToday ? c.onPrimary : count ? c.onPrimaryContainer : c.onSurfaceVariant}
                style={{ typography: "labelSmall" }}
              >
                {["M", "T", "W", "T", "F", "S", "S"][i]}
              </Text>
              <Text
                color={isToday ? c.onPrimary : count ? c.onPrimaryContainer : c.onSurface}
                style={{ typography: "titleMedium", fontWeight: "600" }}
              >
                {date.getDate()}
              </Text>
              {count || scheduled ? (
                <Text
                  color={isToday ? c.onPrimary : c.onPrimaryContainer}
                  style={{ typography: "labelSmall" }}
                >
                  {count ? "✓" : "•"}
                </Text>
              ) : null}
            </Column>
          );
        })}
      </Row>
      <Caption>
        {planned
          ? plural(planned, "session") + " scheduled this week"
          : "Alternate A and B, three days a week."}
      </Caption>
    </Column>
  );
}
