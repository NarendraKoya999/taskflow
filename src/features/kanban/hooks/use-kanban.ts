"use client";

import { useReducer } from "react";
import { INITIAL_TASKS, MAX_TASKS, MAX_TITLE_LENGTH, PRIORITIES, COLUMNS } from "../constants";
import type { Task, Status, Priority } from "../types";

type State = { tasks: Task[]; nextId: number; notice: string };
type Action =
  | { type: "add"; title: string; priority: Priority }
  | { type: "move"; id: number; status: Status }
  | { type: "delete"; id: number }
  | { type: "reset" };

function initialState(): State {
  return { tasks: INITIAL_TASKS.map(task => ({ ...task })), nextId: 7, notice: "" };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "add": {
      const title = action.title.trim();
      if (!title || title.length > MAX_TITLE_LENGTH || !PRIORITIES.includes(action.priority) || state.tasks.length >= MAX_TASKS) return state;
      return { tasks: [...state.tasks, { id: state.nextId, title, status: "todo", priority: action.priority }], nextId: state.nextId + 1, notice: "Sample task added." };
    }
    case "move": {
      if (!COLUMNS.some(column => column.id === action.status)) return state;
      const task = state.tasks.find(item => item.id === action.id);
      if (!task || task.status === action.status) return state;
      return { ...state, tasks: state.tasks.map(item => item.id === action.id ? { ...item, status: action.status } : item), notice: "Task moved to " + COLUMNS.find(column => column.id === action.status)?.label + "." };
    }
    case "delete":
      if (!state.tasks.some(task => task.id === action.id)) return state;
      return { ...state, tasks: state.tasks.filter(task => task.id !== action.id), notice: "Sample task deleted." };
    case "reset":
      return { ...initialState(), notice: "Sample board reset." };
  }
}

export function useKanban() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const completed = state.tasks.filter(task => task.status === "done").length;
  const inProgress = state.tasks.filter(task => task.status === "in-progress").length;
  const progress = state.tasks.length ? Math.round(completed / state.tasks.length * 100) : 0;
  return {
    ...state, completed, inProgress, progress,
    add: (title: string, priority: Priority) => dispatch({ type: "add", title, priority }),
    move: (id: number, status: Status) => dispatch({ type: "move", id, status }),
    remove: (id: number) => dispatch({ type: "delete", id }),
    reset: () => dispatch({ type: "reset" }),
  };
}
