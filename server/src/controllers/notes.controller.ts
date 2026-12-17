import { Request, Response } from "express";
import {
  idParamsSchema,
  noteBodySchema,
  tagQuerySchema,
} from "../schemas/notes.schema";
import { getUserId } from "../utils/getUserId";
import * as notesService from "../services/notes.service";
import * as embeddingsService from "../services/embeddings.service";

export const getNotes = async (req: Request, res: Response) => {
  const { tag } = tagQuerySchema.parse(req.query);

  res.json(await notesService.listNotes(getUserId(req), tag));
};

export const getNote = async (req: Request, res: Response) => {
  const { id } = idParamsSchema.parse(req.params);

  res.json(await notesService.getNote(getUserId(req), id));
};

export const createNote = async (req: Request, res: Response) => {
  const input = noteBodySchema.parse(req.body);

  res.status(201).json(await notesService.createNote(getUserId(req), input));
};

export const updateNote = async (req: Request, res: Response) => {
  const { id } = idParamsSchema.parse(req.params);
  const input = noteBodySchema.parse(req.body);

  res.json(await notesService.updateNote(getUserId(req), id, input));
};

export const deleteNote = async (req: Request, res: Response) => {
  const { id } = idParamsSchema.parse(req.params);

  await notesService.deleteNote(getUserId(req), id);
  res.status(204).end();
};

export const getSimilarNotes = async (req: Request, res: Response) => {
  const { id } = idParamsSchema.parse(req.params);

  res.json(await embeddingsService.findSimilarNotes(getUserId(req), id));
};
