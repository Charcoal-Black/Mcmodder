export interface ScheduleRequestTypes {
  annualCelebration: import("../schedulerequest/types/AnnualCelebrationScheduleRequest").AnnualCelebrationScheduleRequest;
  autoCheckin: import("../schedulerequest/types/AutoCheckinScheduleRequest").AutoCheckinScheduleRequest;
  autoCheckUpdate: import("../schedulerequest/types/AutoCheckUpdateScheduleRequest").AutoCheckUpdateScheduleRequest;
  autoCheckVerify: import("../schedulerequest/types/AutoCheckVerifyScheduleRequest").AutoCheckVerifyScheduleRequest;
  autoHandlePreSubmit: import("../schedulerequest/types/AutoHandlePreSubmitScheduleRequest").AutoHandlePreSubmitScheduleRequest;
  autoSubscribe: import("../schedulerequest/types/AutoSubscribeScheduleRequest").AutoSubscribeScheduleRequest;
  birthdayBlessing: import("../schedulerequest/types/BirthdayBlessingScheduleRequest").BirthdayBlessingScheduleRequest;
}

export interface ScheduleRequest {
  time: number;
  todo: keyof ScheduleRequestTypes;
  userID?: number;
  priority: number;
  id: string;
}

export type ScheduleRequestOption = Partial<
  Record<
    keyof ScheduleRequestTypes,
    import("../schedulerequest/ScheduleRequestType").ScheduleRequestType
  >
>;

export type ScheduleRequestList = ScheduleRequest[];
