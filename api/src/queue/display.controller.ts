import { Controller, Get } from '@nestjs/common';
import { DisplayService, DisplayState } from './display.service';

/** R-03: the room display needs no account; it shows codes only (D-004). */
@Controller('display')
export class DisplayController {
  constructor(private readonly display: DisplayService) {}

  @Get()
  state(): Promise<DisplayState> {
    return this.display.state();
  }
}
