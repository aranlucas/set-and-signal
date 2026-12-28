import { RNHostView } from "@expo/ui";
import { useState } from "react";
import { View } from "react-native";
import { uid } from "@/shared/lib/format";
import { defaultPlateSetup } from "@/domain/training/plates";
import { SESSION_EQUIPMENT } from "@/domain/training/session-planner";
import { e1rmSeries, estimate1RM } from "@/domain/training/onerm";
import type { Gym } from "@/shared/lib/types";
import { nameOf } from "./model";
import { Library } from "./routines";
import {
  Button,
  Card,
  Info,
  Title,
  Input,
  Row,
  useColors,
  fmt,
  numeric,
  type ScreenProps,
} from "./ui";

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((i) => i !== id) : [...list, id];
}

function weights(raw: string) {
  return [
    ...new Set(
      raw
        .split(/[,\s]+/)
        .filter(Boolean)
        .map((n) => numeric(n, 0.01)),
    ),
  ].toSorted((a, b) => a - b);
}

export function GymPicker({ state, save }: Pick<ScreenProps, "state" | "save">) {
  if (!state.gyms?.length) {
    return null;
  }

  return (
    <Row>
      <Button
        selected={!state.gymId}
        onPress={() =>
          save((d) => {
            delete d.gymId;
          })
        }
      >
        No gym
      </Button>
      {state.gyms.map((g) => (
        <Button
          key={g.id}
          selected={g.id === state.gymId}
          onPress={() =>
            save((d) => {
              d.gymId = g.id;
            })
          }
        >
          {g.name}
        </Button>
      ))}
    </Row>
  );
}

export function Gyms(props: ScreenProps) {
  const { state, save } = props;
  const [gym, edit] = useState<Gym | null>(null);
  const [bar, setBar] = useState("");
  const [plates, setPlates] = useState("");
  const [bells, setBells] = useState("");
  const [stacks, setStacks] = useState<Record<string, string>>({});
  const [picking, pick] = useState(false);

  function open(g: Gym) {
    edit(g);
    setBar(String(g.plates.bar));
    setPlates(g.plates.avail.join(", "));
    setBells(g.dumbbells.join(", "));
    setStacks(
      Object.fromEntries(Object.entries(g.stacks).map(([id, values]) => [id, values.join(", ")])),
    );
  }

  if (!gym) {
    return (
      <Card>
        <Title>Gyms</Title>
        <GymPicker {...props} />
        <Info>Choose a gym before starting. Its equipment also pre-fills Adapt.</Info>
        {state.gyms?.map((g) => (
          <Button key={g.id} onPress={() => open(g)}>
            Edit {g.name}
          </Button>
        ))}
        <Button
          onPress={() =>
            open({
              id: uid(),
              name: "",
              equipment: [],
              plates: defaultPlateSetup(state.unit),
              dumbbells: [],
              stacks: {},
            })
          }
        >
          New gym
        </Button>
      </Card>
    );
  }

  if (picking) {
    return (
      <>
        <Button onPress={() => pick(false)}>Cancel</Button>
        <Library
          {...props}
          pick={(id) => {
            setStacks({ ...stacks, [id]: stacks[id] ?? "" });
            pick(false);
          }}
        />
      </>
    );
  }

  return (
    <Card>
      <Title>Gym equipment · {state.unit}</Title>
      <Input label="Gym name" value={gym.name} set={(name) => edit({ ...gym, name })} />
      <Row>
        {SESSION_EQUIPMENT.map((eq) => (
          <Button
            key={eq}
            selected={gym.equipment.includes(eq)}
            onPress={() => edit({ ...gym, equipment: toggle(gym.equipment, eq) })}
          >
            {eq}
          </Button>
        ))}
      </Row>
      <Input number label="Bar weight" value={bar} set={setBar} />
      <Input label="Plate sizes, separated by commas" value={plates} set={setPlates} />
      <Input label="Dumbbell weights, separated by commas" value={bells} set={setBells} />
      {Object.keys(stacks).map((id) => (
        <Input
          key={id}
          label={nameOf(id) + " · available loads (clear to remove)"}
          value={stacks[id]}
          set={(s) => setStacks({ ...stacks, [id]: s })}
        />
      ))}
      <Button onPress={() => pick(true)}>Add machine stack</Button>
      <Button
        primary
        disabled={!gym.name.trim()}
        onPress={() =>
          save((d) => {
            const next = {
              ...gym,
              plates: { on: true, bar: numeric(bar), avail: weights(plates) },
              dumbbells: weights(bells),
              stacks: Object.fromEntries(
                Object.entries(stacks)
                  .filter(([, s]) => s.trim())
                  .map(([id, s]) => [id, weights(s)]),
              ),
            };

            d.gyms = [...(d.gyms ?? []).filter((g) => g.id !== gym.id), next];
            d.gymId = gym.id;
          }, "plan")
        }
      >
        Save and use gym
      </Button>
      <Button onPress={() => edit(null)}>Cancel</Button>
    </Card>
  );
}

export function Modules({ state, save }: ScreenProps) {
  return (
    <>
      <Title>Show in Plan</Title>
      <Row>
        {[
          ["stats", "Training stats"],
          ["bodyweight", "Body measurements"],
          ["stats/recovery", "Recovery"],
          ["tools", "Tools"],
          ["ai", "Coach"],
          ["transfer", "Import & export"],
        ].map(([id, name]) => (
          <Button
            key={id}
            selected={!state.hidden?.includes(id)}
            onPress={() =>
              save((d) => {
                d.hidden = toggle(d.hidden ?? [], id);
              })
            }
          >
            {name}
          </Button>
        ))}
      </Row>
    </>
  );
}

export function range(w: number, r: number) {
  const estimates = ["epley", "brzycki", "lombardi"].flatMap((f) => estimate1RM(w, r, f) ?? []);

  return estimates.length && r > 1
    ? " · Range " + fmt(Math.min(...estimates)) + "–" + fmt(Math.max(...estimates))
    : "";
}

export function Lifts({ state, save }: ScreenProps) {
  const c = useColors();
  const pins = state.pins ?? [];

  const ids = [
    ...new Set([
      ...pins,
      ...state.workouts.toReversed().flatMap((w) => w.entries.map((e) => e.id)),
    ]),
  ];

  const [query, search] = useState("");

  if (!ids.length) {
    return null;
  }

  const chart = state.chart ?? { id: ids[0], metric: "max", count: 10 };
  const id = ids.includes(chart.id) ? chart.id : ids[0];
  const points = e1rmSeries(state, id).slice(-chart.count);
  const values = points.map((p) => (chart.metric === "max" ? p.y : p.w));
  const last = points.at(-1);

  return (
    <>
      <Title>Key lifts</Title>
      <Input label="Find a logged lift" value={query} set={search} />
      <Row>
        {ids
          .filter((i) => nameOf(i).toLowerCase().includes(query.toLowerCase()))
          .slice(0, 12)
          .map((i) => (
            <Button
              key={i}
              selected={i === id}
              onPress={() =>
                save((d) => {
                  d.chart = { ...chart, id: i };
                })
              }
            >
              {pins.includes(i) ? "★ " : ""}
              {nameOf(i)}
            </Button>
          ))}
      </Row>
      <Title>{nameOf(id)}</Title>
      <Row>
        <Button
          disabled={pins.length >= 8 && !pins.includes(id)}
          onPress={() =>
            save((d) => {
              d.pins = toggle(pins, id);
            })
          }
        >
          {pins.includes(id) ? "Unpin" : "Pin lift"}
        </Button>
        <Button
          onPress={() =>
            save((d) => {
              d.chart = { ...chart, id, metric: chart.metric === "max" ? "load" : "max" };
            })
          }
        >
          {chart.metric === "max" ? "Estimated 1RM" : "Best set load"}
        </Button>
        <Button
          onPress={() =>
            save((d) => {
              d.chart = { ...chart, id, count: chart.count === 10 ? 30 : 10 };
            })
          }
        >
          Last {chart.count}
        </Button>
      </Row>
      {last ? (
        <>
          <Info>
            {last.d} · {fmt(values.at(-1) ?? 0)} {state.unit}
            {chart.metric === "max" ? range(last.w, last.r) : ""}
          </Info>
          <RNHostView matchContents={{ vertical: true }}>
            <View style={{ height: 110, flexDirection: "row", alignItems: "flex-end", gap: 3 }}>
              {values.map((n, i) => (
                <View
                  key={i}
                  accessible
                  accessibilityLabel={points[i].d + " · " + fmt(n)}
                  style={{
                    flex: 1,
                    backgroundColor: c.primary,
                    borderRadius: 3,
                    height: (100 * n) / Math.max(1, ...values),
                  }}
                />
              ))}
            </View>
          </RNHostView>
          <Info>
            {points[0].d} – {last.d}
          </Info>
        </>
      ) : (
        <Info>No weighted sets with 1–12 reps yet.</Info>
      )}
    </>
  );
}
