"""Generate five original nonverbal, physically modelled gopher cues; requires NumPy/SciPy."""
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io import wavfile

RATE = 24000
RNG = np.random.default_rng(109636)
OUT = Path(__file__).resolve().parent


def timeline(duration):
    return np.arange(round(duration * RATE)) / RATE


def track(t, points):
    return np.interp(t, *zip(*points))


def transient_noise(t, lo, hi):
    b = signal.butter(2, [lo, hi], "bandpass", fs=RATE, output="sos")
    n = signal.sosfilt(b, RNG.normal(size=len(t)))
    return n / max(np.std(n), 0.001)


def airflow(t, shape, lo=420, hi=4400, rate=13):
    # Unsteady air through a partly open mouth: broadband breath plus low air pumping.
    pump = transient_noise(t, 8, 70)
    trem = np.clip(0.93 + 0.10 * pump + 0.052 * np.sin(2*np.pi*rate*t), 0.3, 1.5)
    n = 0.78 * transient_noise(t, lo, hi) + 0.22 * transient_noise(t, 150, 1350)
    return n * track(t, shape) * trem


def voice(t, pressure, pitch, frequencies, level, rough=0.16):
    # Pressure-dependent glottal closure and Irregular cycle timing, rather than cut-up syllables.
    # Each oscillator harmonic couples to broad physical cavities and radiates more on closing.
    f0 = track(t, pitch)
    p = track(t, pressure)
    jitter = transient_noise(t, 9, 120) * rough * 0.035
    flutter = rough * 0.05 * np.sin(2*np.pi*19.7*t)
    theta = np.cumsum(2*np.pi*f0*(1+jitter+flutter)/RATE)
    f1, f2, f3 = [track(t, r) for r in frequencies]
    y = np.zeros_like(t)
    for h in range(1, 21):
        hz = f0*h
        cavity = 0.32/np.sqrt(h)
        for middle, width, weight in [(f1, 205, 1.15), (f2, 360, 0.57), (f3, 595, 0.21)]:
            cavity += weight / np.sqrt(1 + ((hz - middle) / width)**4)
        weight = cavity / (h**(1.05 + .35*(1 - p)))
        core = np.sin(h*theta + np.arctan(h*.41))
        y += weight * core
    irregular = np.sin(.5*theta + .88) * (.42-.29*p)
    y += rough*irregular
    return y*p*track(t,level)


def strike(t, at, length, amount, lo=300, hi=2800):
    d = np.maximum(t-at,0)
    return amount*(d>0)*np.minimum(d/.007,1)*np.exp(-d/length)*transient_noise(t,lo,hi)


def finish(name, t, sound, peak):
    clean = signal.sosfilt(signal.butter(2, 80, "highpass", fs=RATE, output="sos"), sound)
    clean *= np.sin(np.pi/2*np.clip(t/.008,0,1))**2 * np.sin(np.pi/2*np.clip((t[-1]-t)/.025,0,1))**2
    clean = np.tanh(clean/(2*np.std(clean) + 1e-9))
    wave = np.round(peak*32767*clean/np.max(abs(clean))).astype(np.int16)
    wavfile.write(OUT/f"{name}.wav", RATE, wave)


t = timeline(.68)
chirp = voice(t, [(0,0),(.052,0),(.082,1),(.126,.76),(.167,0),(.213,0),(.239,.89),(.288,1),(.356,.52),(.42,0),(.68,0)],
    [(0,385),(.075,434),(.107,635),(.160,547),(.235,487),(.284,688),(.330,579),(.418,355)],
    [[(0,780),(.31,950),(.51,670)],[(0,2200),(.32,2560),(.52,1860)],[(0,3710)]],
    [(0,.52),(.20,.59),(.382,.53)],.12)
chirp += airflow(t,[(0,0),(.042,.039),(.12,.017),(.18,.019),(.30,.039),(.40,.092),(.49,.016),(.57,0)],650,4700,21)
chirp += strike(t,.416,.022,.035,750,5800)
finish("pleased-chirrup",t,chirp,.57)

t = timeline(.79)
huff = airflow(t, [(0,0),(.057,.069),(.132,.037),(.209,.015),(.228,.085),(.256,.52),(.312,.74),(.377,.34),(.482,.095),(.65,.037),(.763,0)],290,3580,11)
huff += voice(t,[(0,0),(.232,0),(.262,.67),(.289,.59),(.33,.09),(.377,0)],[(0,316),(.25,275),(.34,186)],
    [[(0,680),(.36,530)],[(0,1320)],[(0,2590)]],[(0,.13)],.37)
huff += strike(t,.506,.018,.045,520,4900)
finish("sulk-huff",t,huff,.53)

t = timeline(.82)
effort = voice(t,[(0,0),(.083,0),(.119,.46),(.179,.82),(.25,.89),(.275,.48),(.348,.53),(.378,.18),(.401,0)],[(0,284),(.121,264),(.217,338),(.314,250),(.395,192)],
    [[(0,600),(.29,747),(.38,485)],[(0,1480),(.38,1180)],[(0,3030)]],[(0,.82)],.45)
effort += airflow(t,[(0,0),(.041,.032),(.113,.069),(.205,.16),(.28,.26),(.36,.08),(.422,.26),(.507,.10),(.645,.019),(.74,0)],270,3350,16)
effort += strike(t,.239,.046,.17,120,1500) + strike(t,.411,.038,.062,200,3700)
finish("shove-grunt",t,effort,.62)

t = timeline(.71)
gasp = airflow(t,[(0,0),(.033,.033),(.076,.25),(.118,.64),(.172,.58),(.24,.29),(.284,.015),(.328,.03),(.36,.37),(.421,.18),(.497,.036),(.623,0)],480,5700,17)
gasp += voice(t,[(0,0),(.106,0),(.147,.49),(.183,.43),(.233,.19),(.283,0)],[(0,455),(.115,497),(.147,754),(.183,701),(.238,418),(.286,387)],
    [[(0,918),(.27,735)],[(0,2100),(.232,1870)],[(0,3780)]],[(0,.65)],.43)
gasp += strike(t,.338,.051,.13,160,1450) + strike(t,.474,.034,.064,160,3150)
finish("tumble-gasp",t,gasp,.64)

t = timeline(1.36)
mud = airflow(t,[(0,0),(.04,.076),(.09,.18),(.146,.086),(.202,.021),(.298,.056),(.445,.30),(.52,.46),(.66,.36),(.81,.23),(.99,.11),(1.22,.042),(1.35,0)],240,2720,6)
mud += voice(t,[(0,0),(.373,0),(.417,.5),(.457,.60),(.573,.36),(.65,.27),(.73,.20),(.87,.023),(.97,0)],
    [(0,272),(.42,298),(.56,230),(.77,190),(.97,170)],
    [[(0,620),(.86,490)],[(0,1300),(.85,880)],[(0,2440)]],[(0,.48)],.38)
for at,length,amount in [(0.14,.027,.12),(.23,.019,.07),(.328,.042,.11),(.521,.023,.10),(.60,.014,.06),(.914,.028,.067)]:
    mud += strike(t,at,length,amount,110,1400)
finish("muddy-exhale",t,mud,.57)
