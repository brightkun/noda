import { Request, Response } from "express";
import { getUserId } from "../utils/getUserId";
import * as reviewService from "../services/review.service";

export const getToday = async (req: Request, res: Response) => {
  res.json(await reviewService.getTodayCards(getUserId(req)));
};
