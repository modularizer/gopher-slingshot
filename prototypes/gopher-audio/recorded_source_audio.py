"""Decode and shape the CC0 whoop and bell without loading any voice model."""
import subprocess

import numpy as np

RATE=24000


def run_filter(samples, filters):
    args = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE),
            "-ac", "1", "-i", "pipe:0", "-af", filters,
            "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"]
    result = subprocess.run(args, input=np.asarray(samples, np.float32).tobytes(),
                            check=True, capture_output=True)
    return np.frombuffer(result.stdout, np.float32)


def as_mono(path):
    args=["ffmpeg","-hide_banner","-loglevel","error","-i",str(path),"-ac","1","-ar",str(RATE),
          "-f","f32le","-"]
    return np.frombuffer(subprocess.run(args,check=True,stdout=subprocess.PIPE).stdout,np.float32)


def tail_fade(x,last):
    y=x.copy()
    count=min(len(y),round(last*RATE))
    y[-count:]*=np.linspace(1,0,count)**2
    return y


def peak(x):
    return x/max(.08,np.max(np.abs(x)))


def whoop(path):
    y=as_mono(path)[round(.125*RATE):round(.69*RATE)]
    y=run_filter(y,f"asetrate={round(RATE*1.13)},aresample={RATE},highpass=f=155")
    return peak(tail_fade(y,.055))


def bell(path):
    y=as_mono(path)[round(.235*RATE):]
    y=run_filter(y,
                  f"asetrate={round(RATE*1.37)},aresample={RATE},"
                  "highpass=f=90,equalizer=f=990:t=q:w=.7:g=2.1")
    y=y[:round(1.66*RATE)]
    return peak(tail_fade(y,.51))


