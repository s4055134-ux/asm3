let pgHands;
let handModelLeft, handModelRight;

// --- APP STATES ---
let appState = 0; 

// --- TUTORIAL VARS ---
let tutorialStep = 0;
let tutorialTimer = 0;
let tutorialPrevX = 0;
let tutorialPrevY = 0;
let tutorialMovementScore = 0;
let tutorialHandStability = 0;
const MOVEMENT_THRESHOLD = 50; 
let tutorialTypewriterTimer; 

// --- INTRO VARS ---
let introState = 0; 
let introTimer = 0;
let introExpansion = 0; 
let introSlideProgress = 0;

// MAIN LOOP VARS
let sequenceStep = 0; 
let wasClosedPrevious = true;

let isGradientMode = false; 
let colorMono;              

let activeLeftHand = null;
let activeRightHand = null;
let leftStabilityTimer = 0;
let rightStabilityTimer = 0;
const STABILITY_THRESHOLD = 3; 

// --- AUDIO VARS ---
let oscTutorial, envTutorial; 
let pianoOsc, pianoEnv;
let lowPass; 
let reverb, delay;
let isAudioActive = false;

// Pentatonic Scales (A Minor & C Major - Hòa quyện tuyệt đối)
let notesClosed = [196.00, 220.00, 261.63, 293.66, 329.63]; // G3, A3, C4, D4, E4
let notesOpen = [329.63, 392.00, 440.00, 523.25, 587.33];   // E4, G4, A4, C5, D5

let arpIndex = 0;
let lastArpTime = 0;
let arpInterval = 800; 

// --- AUTO ROTATION ---
let autoRotY = 0; 

// --- CLASS VERTEX (SOFT PHYSICS) ---
class WireframeVertex {
    constructor(x, y, z, centerX, centerY, centerZ) {
        this.basePos = createVector(x, y, z); 
        this.currentPos = this.basePos.copy();
        this.vel = createVector(0, 0, 0);
        this.randomPhase = random(TWO_PI); 

        let distFromCenter = dist(x, y, z, centerX, centerY, centerZ);
        this.fixedColorVal = constrain(map(distFromCenter, 0, 220, 0, 1), 0, 1);
        this.introTarget = this.basePos.copy();

        this.chaosPos = p5.Vector.add(this.basePos, p5.Vector.random3D().mult(random(200, 800)));
        this.cloudPos = p5.Vector.random3D().mult(random(80, 350)); 
        
        let dir = p5.Vector.sub(this.basePos, createVector(centerX, centerY, centerZ));
        dir.normalize(); 
        if (random() < 0.2) dir.mult(random(0, 60)); 
        else dir.mult(random(280, 320)); 
        this.spherePos = dir;
        
        this.clusterIdx = floor(random(3));
        let clusterCenter;
        if (this.clusterIdx === 0) clusterCenter = createVector(-200, -150, 0); 
        else if (this.clusterIdx === 1) clusterCenter = createVector(0, 200, 50); 
        else clusterCenter = createVector(200, -150, -50); 
        let scatter = p5.Vector.random3D();
        if (random() < 0.1) scatter.mult(random(100, 300));
        else scatter.mult(random(0, 100));
        this.clusterPos = p5.Vector.add(clusterCenter, scatter);
    }

    randomizeIntroTarget() {
        let offset = p5.Vector.random3D().mult(random(150, 400)); 
        this.introTarget = p5.Vector.add(this.basePos, offset);
    }

    updateIntro(amt) {
        let target = p5.Vector.lerp(this.basePos, this.introTarget, amt);
        if (amt > 0.5) {
            let floatStrength = map(amt, 0.5, 1, 0, 1); 
            let time = frameCount * 0.01; 
            let hoverX = sin(time + this.randomPhase) * 20 * floatStrength;
            let hoverY = cos(time * 0.8 + this.randomPhase) * 20 * floatStrength;
            let hoverZ = sin(time * 0.5 + this.randomPhase) * 20 * floatStrength;
            target.add(hoverX, hoverY, hoverZ);
        }
        this.currentPos.lerp(target, 0.1); 
    }

    update(expansionAmt, step) {
        let target;
        let t = constrain(expansionAmt, 0, 1); 
        if (step === 0) target = p5.Vector.lerp(this.basePos, this.spherePos, t);      
        else if (step === 1) target = p5.Vector.lerp(this.basePos, this.chaosPos, t);   
        else if (step === 2) target = p5.Vector.lerp(this.basePos, this.clusterPos, t); 
        else target = p5.Vector.lerp(this.basePos, this.cloudPos, t);                   

        let force = p5.Vector.sub(target, this.currentPos);
        
        // GIẢM STIFFNESS & TĂNG DAMPING ĐỂ GIẢM ĐỘ NẢY
        let stiffnessBase = (step === 1) ? 0.08 : 0.04; 
        let stiffness = map(this.fixedColorVal, 0, 1, stiffnessBase, 0.01);
        force.mult(stiffness);
        
        this.vel.add(force);
        this.vel.mult(0.90); // Damping cao
        
        this.currentPos.add(this.vel);
    }
}

let leftHandData = { vertices: [], faces: [] };
let rightHandData = { vertices: [], faces: [] };
let bgParticles = []; 
let config = { density: 1, handOpacity: 200 };
let colorCore, colorMid, colorOuter;
let isDarkMode = false; 
let handPose, video, hands = [];
let isWebcamOn = false; 
let skeletonCanvas, skeletonCtx;
let isInitializedMain = false;

const storyContent = `Vốn là sợi, ta đan thành lưới. Ngỡ là nhà, hóa ra là kìm kẹp. Liên kết vỡ đôi. Ta lại về làm bụi, trôi dạt giữa vô cùng.`;

let fgColor = 20;   
let bgColor = 244;  
let camX = 0, camY = 0, camZ = 0;
let targetCamX = 0, targetCamY = 0, targetCamZ = 0;
let currentExpansion = 0;
let targetExpansion = 0;
let isClosed = true; 

function preload() {
    handPose = ml5.handPose({ flipped: true });
    handModelLeft = loadModel('assets/hand left.obj', true);
    handModelRight = loadModel('assets/hand right.obj', true);
}

function setup() {
    let cnv = createCanvas(windowWidth, windowHeight);
    cnv.style('z-index', '1');
    pgHands = createGraphics(windowWidth, windowHeight, WEBGL);
    pgHands.pixelDensity(pixelDensity());
    setupIntro();
    setupBackgroundParticles(); 
    prepareHandData();
    
    // --- FLASHLIGHT MOUSE TRACKING (FIXED OFFSET) ---
    let title = document.querySelector('.main-title');
    if(title){
        document.addEventListener('mousemove', (e) => {
            let rect = title.getBoundingClientRect(); // Lấy vị trí thực tế của tiêu đề
            let x = e.clientX - rect.left; // Tọa độ X tương đối trong thẻ h1
            let y = e.clientY - rect.top;  // Tọa độ Y tương đối trong thẻ h1
            title.style.setProperty('--x', x + 'px');
            title.style.setProperty('--y', y + 'px');
        });
    }
    
    // --- AUDIO SETUP ---
    // 1. Typewriter Sound (Shared Osc)
    oscTutorial = new p5.Oscillator('sine');
    oscTutorial.start();
    oscTutorial.amp(0); 
    envTutorial = new p5.Envelope();
    envTutorial.setADSR(0.005, 0.05, 0.0, 0.0);

    // 2. Main Piano (Sine Wave - Glassy)
    pianoOsc = new p5.Oscillator('sine'); 
    pianoOsc.start();
    pianoOsc.amp(0); 
    pianoOsc.disconnect(); 

    // LowPass: 800Hz - 4000Hz (Range rộng để nghe rõ)
    lowPass = new p5.LowPass();
    lowPass.freq(1000); 
    lowPass.res(0.1);  
    pianoOsc.connect(lowPass);

    pianoEnv = new p5.Envelope();
    pianoEnv.setADSR(0.01, 0.4, 0.2, 3.0); // Release dài

    reverb = new p5.Reverb();
    reverb.process(lowPass, 4, 2); 

    delay = new p5.Delay();
    delay.process(lowPass, 0.75, 0.4, 2300); 

    colorCore = color('#0033ff');  
    colorMid = color('#ccff00');   
    colorOuter = color('#ff0066');
    colorMono = color('#000000');
    
    // Set default Master Volume
    outputVolume(0.5); 

    initUISetup();
}

function startAmbientMusic() {
    if (isAudioActive) return;
    isAudioActive = true;
    userStartAudio(); 
}

function updateAudioLogic() {
    if (!isAudioActive) return;

    if (millis() - lastArpTime > arpInterval) {
        
        // FIX CRASH: Không dùng lowPass.freq().value
        let targetFreq = map(currentExpansion, 0, 1.5, 800, 3500);
        lowPass.freq(targetFreq, 0.2); 

        // Chọn nốt nhạc
        let openProbability = map(currentExpansion, 0.2, 0.8, 0, 1, true);
        let targetNote;
        if (random() < openProbability) {
             targetNote = notesOpen[arpIndex % notesOpen.length];
        } else {
             targetNote = notesClosed[arpIndex % notesClosed.length];
        }

        pianoOsc.freq(targetNote);
        
        let vol = map(currentExpansion, 0, 1.5, 0.3, 0.6); 
        pianoEnv.setRange(vol, 0);
        pianoEnv.play(pianoOsc);

        arpIndex++;
        lastArpTime = millis();
    }
}

// Hàm phát tiếng gõ
function playTypewriterSound(freq, vol) {
    oscTutorial.freq(freq);
    envTutorial.setRange(vol, 0); 
    envTutorial.play(oscTutorial);
}

function initUISetup() {
    // --- VOLUME SLIDER ---
    const sliderVolume = document.getElementById('slider-volume');
    const valVolume = document.getElementById('val-volume');
    if(sliderVolume){
        sliderVolume.addEventListener('input', (e) => {
            let val = parseFloat(e.target.value);
            valVolume.innerText = val.toFixed(1);
            outputVolume(val, 0.1); // Master Volume Control
        });
    }

    const sliderDensity = document.getElementById('slider-density');
    const valDensity = document.getElementById('val-density');
    if(sliderDensity) {
        sliderDensity.addEventListener('input', (e) => {
            let val = parseInt(e.target.value);
            valDensity.innerText = val;
            config.density = val;
        });
    }
    
    const sliderHandOpacity = document.getElementById('slider-hand-opacity');
    const valHandOpacity = document.getElementById('val-hand-opacity');
    if(sliderHandOpacity) {
        sliderHandOpacity.addEventListener('input', (e) => {
            let val = parseInt(e.target.value);
            valHandOpacity.innerText = val;
            config.handOpacity = val;
        });
    }
    
    if(document.getElementById('picker-core')) document.getElementById('picker-core').addEventListener('input', (e) => { colorCore = color(e.target.value); });
    if(document.getElementById('picker-mid')) document.getElementById('picker-mid').addEventListener('input', (e) => { colorMid = color(e.target.value); });
    if(document.getElementById('picker-outer')) document.getElementById('picker-outer').addEventListener('input', (e) => { colorOuter = color(e.target.value); });
    if(document.getElementById('picker-mono')) document.getElementById('picker-mono').addEventListener('input', (e) => { colorMono = color(e.target.value); });

    const toggleGradient = document.getElementById('toggle-gradient');
    const monoControls = document.getElementById('mono-controls');
    const gradientControls = document.getElementById('gradient-controls');

    if(toggleGradient) {
        toggleGradient.addEventListener('change', (e) => {
            isGradientMode = e.target.checked;
            if (isGradientMode) {
                monoControls.classList.add('hidden');
                gradientControls.classList.remove('hidden');
            } else {
                monoControls.classList.remove('hidden');
                gradientControls.classList.add('hidden');
            }
        });
    }

    initWindowSystem();
}

function prepareHandData() {
    if (handModelLeft && handModelRight) {
        leftHandData = processGeometry(handModelLeft, true);
        rightHandData = processGeometry(handModelRight, false);
    }
}

function setupBackgroundParticles() {
    bgParticles = [];
    let count = 150;
    for (let i = 0; i < count; i++) {
        bgParticles.push({
            x: random(-width, width),
            y: random(-height, height),
            z: random(-500, 200),
            baseX: random(-width, width),
            baseY: random(-height, height),
            speed: random(0.2, 0.5),
            offset: random(1000)
        });
    }
}

function setupIntro() {
    introState = 0;
    introSlideProgress = 0;
    introExpansion = 0;
    introTimer = 0;
}

window.triggerPermissionFlow = function() {
    document.getElementById('intro-ui').style.display = 'none';
    document.getElementById('permission-modal').style.display = 'flex';
    appState = 1; 
};

window.grantCameraAccess = function() {
    userStartAudio(); 
    document.getElementById('permission-modal').style.display = 'none';
    initCameraAndTutorial();
};

function initCameraAndTutorial() {
    appState = 2; 
    document.getElementById('tutorial-ui').style.display = 'flex';
    
    video = createCapture(VIDEO, { flipped: true });
    video.size(320, 240); 
    video.parent('tutorial-webcam-slot'); 
    video.style('z-index', '0');
    
    isWebcamOn = true;
    handPose.detectStart(video, gotHands);
    
    skeletonCanvas = document.getElementById('tutorial-skeleton-canvas');
    skeletonCtx = skeletonCanvas.getContext('2d');
    skeletonCanvas.width = 320;
    skeletonCanvas.height = 240;

    tutorialStep = 0;
    updateTutorialText("Please raise your RIGHT hand.", null, true);
}

// --- UPDATED TUTORIAL TEXT WITH PAUSE & QUIET E6 SOUND ---
function updateTutorialText(msg, callback, playSound = false) {
    const el = document.getElementById('tutorial-instruction');
    el.innerHTML = '';
    clearTimeout(tutorialTypewriterTimer);
    
    let i = 0;
    const speed = 55; 
    
    function typing() {
        if (i < msg.length) {
            let char = msg.charAt(i);
            el.innerHTML += char;
            
            let delayTime = speed;
            // Dừng ở dấu câu
            if (char === '.' || char === ',') {
                delayTime = 400; // Nghỉ 400ms
            } else {
                // Intro: E6 (1318.51 Hz), Volume rất nhỏ (0.02 - 0.03) để không loạn nhạc
                if(playSound) playTypewriterSound(1318.51, random(0.02, 0.03));
            }
            
            i++;
            tutorialTypewriterTimer = setTimeout(typing, delayTime);
        } else {
            if (callback) callback();
        }
    }
    typing();
}

window.finishTutorial = function() {
    document.getElementById('tutorial-ui').style.display = 'none';
    appState = 3; 
    
    video.parent('webcam-wrapper'); 
    
    skeletonCanvas = document.getElementById('skeleton-overlay');
    skeletonCtx = skeletonCanvas.getContext('2d');
    skeletonCanvas.width = 320;
    skeletonCanvas.height = 240;

    startAmbientMusic();
    startTypewriterEffect();
};

// --- UPDATED STORY TEXT WITH PAUSE & B5 SOUND ---
function startTypewriterEffect() {
    const container = document.getElementById('story-container');
    const textElement = document.getElementById('story-text');
    container.style.display = 'flex'; 
    textElement.innerHTML = '';
    let index = 0;
    const speed = 55; 
    
    function typeWriter() {
        if (index < storyContent.length) {
            let char = storyContent.charAt(index);
            textElement.innerHTML += char;
            
            let delayTime = speed;
            // Dừng ở dấu câu
            if (char === '.' || char === ',') {
                delayTime = 500; // Nghỉ lâu hơn chút cho văn bản
            } else {
                // Story: B5 (987.77 Hz), Volume vừa phải (0.05)
                playTypewriterSound(987.77, 0.05); 
            }

            index++;
            setTimeout(typeWriter, delayTime);
        } else setTimeout(() => transitionToMain(), 2000);
    }
    typeWriter();
}

function transitionToMain() {
    const storyDiv = document.getElementById('story-container');
    storyDiv.style.opacity = '0';
    setTimeout(() => { storyDiv.style.display = 'none'; }, 1000);
    appState = 4; // MAIN
    document.getElementById('main-interface').style.display = 'block';
    isInitializedMain = true;
}

function draw() {
    background(bgColor);
    pgHands.clear();
    pgHands.reset();
    
    // UPDATE AUDIO SAFELY
    if (appState >= 3) {
        updateAudioLogic();
    }

    if (appState === 0 || appState === 1) {
        runIntroAnimation();
    } else if (appState === 2) {
        drawGlobalAmbientNet(40);
        image(pgHands, 0, 0, width, height);
        runTutorialLogic();
        drawSkeleton(); 
    } else if (appState === 3) {
        drawGlobalAmbientNet(40);
        image(pgHands, 0, 0, width, height);
    } else if (appState === 4) {
        drawMainArtwork();
        drawSkeleton();
    }
}

function runTutorialLogic() {
    if (!hands || hands.length === 0) return;

    let rightHand = hands.find(h => h.handedness === 'Right');
    let leftHand = hands.find(h => h.handedness === 'Left');

    // Tutorial Steps (Giữ nguyên logic cũ)
    if (tutorialStep === 0) {
        if (rightHand) {
            tutorialHandStability++;
            if (tutorialHandStability > 30) {
                tutorialStep = 1;
                tutorialHandStability = 0;
                tutorialPrevX = rightHand.keypoints[9].x;
                updateTutorialText("Move your hand LEFT and RIGHT.", null, true);
            }
        } else tutorialHandStability = 0;
    }
    else if (tutorialStep === 1) {
        if (rightHand) {
            let currX = rightHand.keypoints[9].x;
            tutorialMovementScore += Math.abs(currX - tutorialPrevX);
            tutorialPrevX = currX;
            if (tutorialMovementScore > 400) { 
                tutorialStep = 2;
                tutorialMovementScore = 0;
                tutorialPrevY = rightHand.keypoints[9].y;
                updateTutorialText("Move your hand UP and DOWN.", null, true);
            }
        }
    }
    else if (tutorialStep === 2) {
        if (rightHand) {
            let currY = rightHand.keypoints[9].y;
            tutorialMovementScore += Math.abs(currY - tutorialPrevY);
            tutorialPrevY = currY;
            if (tutorialMovementScore > 300) {
                tutorialStep = 3;
                updateTutorialText("Pinch your THUMB and INDEX finger.", null, true);
            }
        }
    }
    else if (tutorialStep === 3) {
        if (rightHand) {
            let tThumb = rightHand.keypoints[4];
            let tIndex = rightHand.keypoints[8];
            let d = dist(tThumb.x, tThumb.y, tIndex.x, tIndex.y);
            if (d < 30) { 
                tutorialHandStability++;
                if (tutorialHandStability > 20) {
                    tutorialStep = 4;
                    tutorialHandStability = 0;
                    updateTutorialText("Please raise your LEFT hand.", null, true);
                }
            } else tutorialHandStability = 0;
        }
    }
    else if (tutorialStep === 4) {
        if (leftHand) {
            tutorialHandStability++;
            if (tutorialHandStability > 30) {
                tutorialStep = 5;
                tutorialHandStability = 0;
                updateTutorialText("CLOSE your left palm", null, true);
            }
        } else tutorialHandStability = 0;
    }
    else if (tutorialStep === 5) {
        if (leftHand) {
            let wrist = leftHand.keypoints[0];
            let tips = [8, 12, 16, 20];
            let avgSpread = 0;
            for (let t of tips) avgSpread += dist(leftHand.keypoints[t].x, leftHand.keypoints[t].y, wrist.x, wrist.y);
            avgSpread /= 4;
            let palmSize = dist(wrist.x, wrist.y, leftHand.keypoints[9].x, leftHand.keypoints[9].y);
            let ratio = avgSpread / palmSize;
            if (ratio < 1.3) { 
                tutorialHandStability++;
                if (tutorialHandStability > 30) {
                    tutorialStep = 6;
                    tutorialHandStability = 0;
                    updateTutorialText("OPEN your left palm.", null, true);
                }
            } else tutorialHandStability = 0;
        }
    }
    else if (tutorialStep === 6) {
        if (leftHand) {
            let wrist = leftHand.keypoints[0];
            let tips = [8, 12, 16, 20];
            let avgSpread = 0;
            for (let t of tips) avgSpread += dist(leftHand.keypoints[t].x, leftHand.keypoints[t].y, wrist.x, wrist.y);
            avgSpread /= 4;
            let palmSize = dist(wrist.x, wrist.y, leftHand.keypoints[9].x, leftHand.keypoints[9].y);
            let ratio = avgSpread / palmSize;
            if (ratio > 1.8) { 
                tutorialHandStability++;
                if (tutorialHandStability > 30) {
                    tutorialStep = 7;
                    tutorialHandStability = 0;
                    updateTutorialText("CLOSE your left palm", null, true);
                }
            } else tutorialHandStability = 0;
        }
    }
    else if (tutorialStep === 7) {
        if (leftHand) {
            let wrist = leftHand.keypoints[0];
            let tips = [8, 12, 16, 20];
            let avgSpread = 0;
            for (let t of tips) avgSpread += dist(leftHand.keypoints[t].x, leftHand.keypoints[t].y, wrist.x, wrist.y);
            avgSpread /= 4;
            let palmSize = dist(wrist.x, wrist.y, leftHand.keypoints[9].x, leftHand.keypoints[9].y);
            let ratio = avgSpread / palmSize;
            if (ratio < 1.3) { 
                tutorialHandStability++;
                if (tutorialHandStability > 30) {
                    tutorialStep = 8; 
                    let finalMsg = "Great.";
                    updateTutorialText(finalMsg, function() {
                        setTimeout(() => {
                            const el = document.getElementById('tutorial-instruction');
                            el.innerHTML = ""; 
                            updateTutorialText("Are you ready?", function() {
                                document.getElementById('tutorial-ready-btn').style.display = 'block';
                            }, true); 
                        }, 1000); 
                    }, true); 
                }
            } else tutorialHandStability = 0;
        }
    }
}

// --- UPDATED INTRO ANIMATION LOGIC (NO WAIT) ---
function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }

function regenerateIntroMesh() {
    for (let v of leftHandData.vertices) v.randomizeIntroTarget();
    for (let v of rightHandData.vertices) v.randomizeIntroTarget();
}

function runIntroAnimation() {
    if (introState === 0) { 
        introSlideProgress += 0.008; 
        if (introSlideProgress >= 1) {
            introSlideProgress = 1;
            // CẬP NHẬT: BỎ QUA STATE 1 (WAIT), CHUYỂN THẲNG SANG STATE 2 (DISPERSE)
            introState = 2; 
            regenerateIntroMesh(); // Kích hoạt nổ ngay lập tức
        }
    } 
    // State 1 bị loại bỏ
    else if (introState === 2) { 
        introExpansion = lerp(introExpansion, 1, 0.04);
        if (introExpansion > 0.98) {
            introExpansion = 1; 
            introState = 3; 
        }
    } else if (introState === 3) { 
        introExpansion = 1;
    } 

    let startOffset = width * 0.55;
    let endOffset = width * 0.18;
    let currentOffsetValue = endOffset; 

    if (introState === 0) {
        let easedSlide = easeOutCubic(introSlideProgress);
        currentOffsetValue = map(easedSlide, 0, 1, startOffset, endOffset);
    }
    
    let slideDelta = currentOffsetValue - endOffset;

    drawGlobalAmbientNet(40); 

    if (introState > 0) {
        for (let v of leftHandData.vertices) v.updateIntro(introExpansion);
        for (let v of rightHandData.vertices) v.updateIntro(introExpansion);
    } else {
        for (let v of leftHandData.vertices) v.currentPos = v.basePos.copy();
        for (let v of rightHandData.vertices) v.currentPos = v.basePos.copy();
    }

    if (leftHandData.vertices.length > 0) drawIntroHand(leftHandData.vertices, leftHandData.faces, true, slideDelta);
    if (rightHandData.vertices.length > 0) drawIntroHand(rightHandData.vertices, rightHandData.faces, false, slideDelta);

    image(pgHands, 0, 0, width, height);
}

function drawIntroHand(vertices, faces, isLeft, slideDelta) {
    pgHands.push();
    if (isLeft) pgHands.translate(-slideDelta, 0, 0); 
    else pgHands.translate(slideDelta, 0, 0);
    pgHands.scale(1.5);
    let netColor = isDarkMode ? color(255, 255, 255) : color(0, 0, 0);
    let currentAlpha = map(introExpansion, 0, 1, 80, 30); 
    netColor.setAlpha(currentAlpha);
    pgHands.stroke(netColor);
    pgHands.strokeWeight(0.4);
    pgHands.noFill();
    pgHands.beginShape(LINES);
    let density = 2; 
    let limit = map(introExpansion, 0, 1, 500, 5000); 
    for(let i=0; i<faces.length; i+=density) {
        let f = faces[i];
        if (f.length >= 3) {
            let v0 = vertices[f[0]].currentPos;
            let v1 = vertices[f[1]].currentPos;
            let v2 = vertices[f[2]].currentPos;
            if (p5.Vector.dist(v0, v1) < limit) { pgHands.vertex(v0.x, v0.y, v0.z); pgHands.vertex(v1.x, v1.y, v1.z); }
            if (p5.Vector.dist(v1, v2) < limit) { pgHands.vertex(v1.x, v1.y, v1.z); pgHands.vertex(v2.x, v2.y, v2.z); }
            if (p5.Vector.dist(v2, v0) < limit) { pgHands.vertex(v2.x, v2.y, v2.z); pgHands.vertex(v0.x, v0.y, v0.z); }
        }
    }
    pgHands.endShape();
    pgHands.pop();
}

function drawGlobalAmbientNet(opacityVal) {
    pgHands.push();
    let netColor = isDarkMode ? color(255, 255, 255, opacityVal) : color(0, 0, 0, opacityVal);
    pgHands.stroke(netColor);
    pgHands.strokeWeight(0.5);
    let time = frameCount * 0.002;
    pgHands.beginShape(LINES);
    for (let i = 0; i < bgParticles.length; i++) {
        let p = bgParticles[i];
        p.x = p.baseX + map(noise(p.offset, time), 0, 1, -100, 100);
        p.y = p.baseY + map(noise(p.offset + 100, time), 0, 1, -100, 100);
        for (let j = i + 1; j < bgParticles.length; j++) {
            let p2 = bgParticles[j];
            let d = dist(p.x, p.y, p.z, p2.x, p2.y, p2.z);
            if (d < 300) {
                pgHands.vertex(p.x, p.y, p.z);
                pgHands.vertex(p2.x, p2.y, p2.z);
            }
        }
    }
    pgHands.endShape();
    pgHands.pop();
}

function processGeometry(model, isLeft) {
    let s = height * 0.003; 
    let finalOffset = width * 0.18; 
    let yTranslation = -height * 0.04; 
    
    let yRot = isLeft ? 0.2 : -0.2;
    let zRot = -PI / 30;
    let xTranslation = isLeft ? -finalOffset : finalOffset;
    let tempVerts = [];
    for(let i=0; i<model.vertices.length; i++) {
        let v = model.vertices[i];
        let p = createVector(v.x, v.y, v.z);
        p.mult(s);
        let x1 = p.x * cos(yRot) + p.z * sin(yRot);
        let z1 = -p.x * sin(yRot) + p.z * cos(yRot);
        p.x = x1; p.z = z1;
        p.y = -p.y; p.z = -p.z;
        let x2 = p.x * cos(zRot) - p.y * sin(zRot);
        let y2 = p.x * sin(zRot) + p.y * cos(zRot);
        p.x = x2; p.y = y2;
        p.x += xTranslation;
        p.y += yTranslation;
        tempVerts.push(p);
    }
    let centerX = 0; let centerY = 0; let centerZ = 0;
    for(let v of tempVerts) { centerX += v.x; centerY += v.y; centerZ += v.z; }
    centerX /= tempVerts.length; centerY /= tempVerts.length; centerZ /= tempVerts.length;

    let vertices = [];
    for(let i=0; i<tempVerts.length; i++) {
        let p = tempVerts[i];
        vertices.push(new WireframeVertex(p.x, p.y, p.z, centerX, centerY, centerZ));
    }
    let faces = [];
    for(let i=0; i<model.faces.length; i++) faces.push(model.faces[i]);
    return { vertices, faces };
}

function drawMainArtwork() {
    if (!isInitializedMain) return;
    
    // --- STABILITY FILTER ---
    let rawLeft = null;
    let rawRight = null;
    let hasAnyHand = (hands.length > 0 && isWebcamOn);

    if (hasAnyHand) {
        rawLeft = hands.find(h => h.handedness === 'Left');
        rawRight = hands.find(h => h.handedness === 'Right');
    }

    if (rawLeft) {
        leftStabilityTimer++;
        if (leftStabilityTimer > STABILITY_THRESHOLD) {
            activeLeftHand = rawLeft;
            leftStabilityTimer = STABILITY_THRESHOLD;
        }
    } else {
        leftStabilityTimer--;
        if (leftStabilityTimer < 0) {
            activeLeftHand = null;
            leftStabilityTimer = 0;
        }
    }

    if (rawRight) {
        rightStabilityTimer++;
        if (rightStabilityTimer > STABILITY_THRESHOLD) {
            activeRightHand = rawRight;
            rightStabilityTimer = STABILITY_THRESHOLD;
        }
    } else {
        rightStabilityTimer--;
        if (rightStabilityTimer < 0) {
            activeRightHand = null;
            rightStabilityTimer = 0;
        }
    }

    // --- LEFT HAND LOGIC ---
    if (activeLeftHand) {
        let wrist = activeLeftHand.keypoints[0];
        let middleKnuckle = activeLeftHand.keypoints[9]; 
        let palmSize = dist(wrist.x, wrist.y, middleKnuckle.x, middleKnuckle.y);
        if (palmSize < 1) palmSize = 1;
        let tips = [8, 12, 16, 20];
        let currentSpread = 0;
        for (let t of tips) currentSpread += dist(activeLeftHand.keypoints[t].x, activeLeftHand.keypoints[t].y, wrist.x, wrist.y);
        currentSpread /= 4;
        let openRatio = currentSpread / palmSize;
        let ratioClosed = 1.3; 
        let ratioMaxOpen = 2.4; 

        if (openRatio < ratioClosed) {
            targetExpansion = 0;
            isClosed = true;
            if (!wasClosedPrevious) sequenceStep = (sequenceStep + 1) % 4;
        } else {
            isClosed = false;
            targetExpansion = map(openRatio, ratioClosed, ratioMaxOpen, 0.0, 1.8, true); 
        }
        wasClosedPrevious = isClosed;
    } 

    // --- AUTO ROTATE LOGIC ---
    if (!hasAnyHand) {
        autoRotY -= 0.005; 
        targetCamY = autoRotY;
        targetCamX = 0; 
    } else {
        autoRotY = camY; 
        if (activeRightHand) {
            let handX = activeRightHand.keypoints[9].x; 
            let handY = activeRightHand.keypoints[9].y;
            targetCamY = map(handX, 0, video.width, PI, -PI);
            targetCamX = map(handY, 0, video.height, 1.6, -1.6); 
            let tThumb = activeRightHand.keypoints[4];
            let tIndex = activeRightHand.keypoints[8];
            let dPinch = dist(tThumb.x, tThumb.y, tIndex.x, tIndex.y);
            targetCamZ = map(dPinch, 20, 150, -800, 1500, true);
        }
    }

    // Smooth Lerp
    currentExpansion = lerp(currentExpansion, targetExpansion, 0.03);
    camX = lerp(camX, targetCamX, 0.2); 
    camY = lerp(camY, targetCamY, 0.2);
    camZ = lerp(camZ, targetCamZ, 0.2);

    drawGlobalAmbientNet(40);
    pgHands.push();
    
    pgHands.translate(0, 0, camZ); 
    pgHands.rotateX(camX);         
    pgHands.rotateY(camY);

    for (let v of leftHandData.vertices) v.update(currentExpansion, sequenceStep);
    for (let v of rightHandData.vertices) v.update(currentExpansion, sequenceStep);

    pgHands.blendMode(BLEND); 
    let baseAlpha = config.handOpacity;
    let expansionFactor = map(currentExpansion, 0, 1.5, 1.0, 0.5);
    let finalHandAlpha = baseAlpha * expansionFactor;
    pgHands.noFill();
    
    drawWireframe(leftHandData, finalHandAlpha, sequenceStep, currentExpansion);
    drawWireframe(rightHandData, finalHandAlpha, sequenceStep, currentExpansion);
    
    pgHands.pop(); 
    image(pgHands, 0, 0, width, height);
}

function drawWireframe(handData, alphaVal, step, expansionVal) {
    let verts = handData.vertices;
    let faces = handData.faces;
    let stepDensity = config.density;
    let showNodes = (step === 3 || step === 0);
    let strokeW = (step === 3 || step === 0) ? 0.3 : 0.5;
    pgHands.strokeWeight(strokeW); 
    pgHands.beginShape(LINES);
    for(let i=0; i<faces.length; i+=stepDensity) {
        let f = faces[i];
        if (f.length >= 3) {
            let v0 = verts[f[0]].currentPos;
            let v1 = verts[f[1]].currentPos;
            let v2 = verts[f[2]].currentPos;
            let c;
            if (!isGradientMode) {
                c = color(colorMono);
            } else {
                if (step === 2) { 
                    let clusterIdx = verts[f[0]].clusterIdx;
                    if (clusterIdx === 0) c = colorOuter; 
                    else if (clusterIdx === 1) c = colorMid;  
                    else c = colorCore;                   
                } else if (step === 3 || step === 0) { 
                    let clusterIdx = verts[f[0]].clusterIdx; 
                    if (clusterIdx === 0) c = colorCore;      
                    else if (clusterIdx === 1) c = colorMid;  
                    else c = colorOuter;                      
                } else {
                    let t = verts[f[0]].fixedColorVal; 
                    c = (t < 0.5) ? lerpColor(colorCore, colorMid, map(t, 0, 0.5, 0, 1)) : lerpColor(colorMid, colorOuter, map(t, 0.5, 1, 0, 1));
                }
            }
            c.setAlpha(alphaVal);
            pgHands.stroke(c);
            let threshold = 60; 
            let isNetworkMode = (step === 3);
            if (isNetworkMode) {
                if (p5.Vector.dist(v0, v1) < threshold) { pgHands.vertex(v0.x, v0.y, v0.z); pgHands.vertex(v1.x, v1.y, v1.z); }
                if (p5.Vector.dist(v1, v2) < threshold) { pgHands.vertex(v1.x, v1.y, v1.z); pgHands.vertex(v2.x, v2.y, v2.z); }
                if (p5.Vector.dist(v2, v0) < threshold) { pgHands.vertex(v2.x, v2.y, v2.z); pgHands.vertex(v0.x, v0.y, v0.z); }
            } else {
                pgHands.vertex(v0.x, v0.y, v0.z); pgHands.vertex(v1.x, v1.y, v1.z);
                pgHands.vertex(v1.x, v1.y, v1.z); pgHands.vertex(v2.x, v2.y, v2.z);
                pgHands.vertex(v2.x, v2.y, v2.z); pgHands.vertex(v0.x, v0.y, v0.z);
            }
        }
    }
    pgHands.endShape();
    if (showNodes) {
        pgHands.strokeWeight(3.5); 
        pgHands.beginShape(POINTS);
        for(let i=0; i<faces.length; i+=stepDensity) {
            let f = faces[i];
            if (f.length >= 3) {
                 let v0 = verts[f[0]]; 
                 let pos0 = v0.currentPos;
                 let cPoint;
                 if (!isGradientMode) {
                     cPoint = color(colorMono);
                 } else {
                     let clusterIdx = v0.clusterIdx; 
                     if (clusterIdx === 0) cPoint = colorCore;      
                     else if (clusterIdx === 1) cPoint = colorMid;  
                     else cPoint = colorOuter; 
                 }
                 cPoint.setAlpha(alphaVal); 
                 pgHands.stroke(cPoint);
                 pgHands.vertex(pos0.x, pos0.y, pos0.z);
                 let v1 = verts[f[1]];
                 pgHands.vertex(v1.currentPos.x, v1.currentPos.y, v1.currentPos.z);
                 let v2 = verts[f[2]];
                 pgHands.vertex(v2.currentPos.x, v2.currentPos.y, v2.currentPos.z);
            }
        }
        pgHands.endShape();
    }
}

function gotHands(results) {
    if (isWebcamOn) hands = results;
    else hands = [];
}

function drawSkeleton() {
    if (!skeletonCtx) return;
    skeletonCtx.clearRect(0, 0, skeletonCanvas.width, skeletonCanvas.height);
    if (hands.length === 0 || !isWebcamOn) return;
    
    skeletonCtx.lineWidth = 2;
    for (let i = 0; i < hands.length; i++) {
        let hand = hands[i];
        let handColor = (hand.handedness === 'Left') ? '#FFFFFF' : '#000000';
        skeletonCtx.strokeStyle = handColor;
        skeletonCtx.fillStyle = handColor;
        
        for (let j = 0; j < hand.keypoints.length; j++) {
            let keypoint = hand.keypoints[j];
            skeletonCtx.beginPath();
            skeletonCtx.arc(keypoint.x, keypoint.y, 3, 0, 2 * Math.PI);
            skeletonCtx.fill();
        }
        
        if (hand.handedness === 'Left') {
            drawFinger(hand, [0, 1, 2, 3, 4]);
            drawFinger(hand, [0, 5, 6, 7, 8]);
            drawFinger(hand, [0, 9, 10, 11, 12]);
            drawFinger(hand, [0, 13, 14, 15, 16]);
            drawFinger(hand, [0, 17, 18, 19, 20]);
        } else {
            let p4 = hand.keypoints[4]; 
            let p8 = hand.keypoints[8]; 
            skeletonCtx.beginPath();
            skeletonCtx.moveTo(p4.x, p4.y);
            skeletonCtx.lineTo(p8.x, p8.y);
            skeletonCtx.lineWidth = 3;
            skeletonCtx.stroke();
            skeletonCtx.lineWidth = 2;
        }
    }
}

function drawFinger(hand, indices) {
    skeletonCtx.beginPath();
    for (let i = 0; i < indices.length - 1; i++) {
        let p1 = hand.keypoints[indices[i]];
        let p2 = hand.keypoints[indices[i+1]];
        skeletonCtx.moveTo(p1.x, p1.y);
        skeletonCtx.lineTo(p2.x, p2.y);
    }
    skeletonCtx.stroke();
}

function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
    pgHands = createGraphics(windowWidth, windowHeight, WEBGL);
    pgHands.pixelDensity(pixelDensity());
    setupBackgroundParticles(); 
    if (appState === 0) setupIntro();
}

let zIndexCounter = 100;
function toggleWindow(id) {
    const win = document.getElementById(id);
    if (win.style.display === 'flex') {
        if (win.style.zIndex < zIndexCounter) win.style.zIndex = ++zIndexCounter;
    } else {
        win.style.display = 'flex';
        win.style.zIndex = ++zIndexCounter;
    }
}
function closeWindow(id) { document.getElementById(id).style.display = 'none'; }

function initWindowSystem() {
    document.querySelectorAll('.ui-window').forEach(win => {
        win.addEventListener('mousedown', () => win.style.zIndex = ++zIndexCounter);
        dragElement(win);
        makeResizable(win);
    });
}

function dragElement(elmnt) {
    let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
    const header = elmnt.querySelector(".window-header");
    if (header) header.onmousedown = dragMouseDown;
    function dragMouseDown(e) {
        e = e || window.event;
        e.preventDefault();
        pos3 = e.clientX;
        pos4 = e.clientY;
        document.onmouseup = closeDragElement;
        document.onmousemove = elementDrag;
    }
    function elementDrag(e) {
        e = e || window.event;
        e.preventDefault();
        pos1 = pos3 - e.clientX;
        pos2 = pos4 - e.clientY;
        pos3 = e.clientX;
        pos4 = e.clientY;
        elmnt.style.top = (elmnt.offsetTop - pos2) + "px";
        elmnt.style.left = (elmnt.offsetLeft - pos1) + "px";
    }
    function closeDragElement() {
        document.onmouseup = null;
        document.onmousemove = null;
    }
}

function makeResizable(elmnt) {
    const resizers = elmnt.querySelectorAll('.resizer-handle');
    if (resizers.length === 0) return;
    let original_width = 0, original_height = 0, original_x = 0, original_y = 0, original_mouse_x = 0, original_mouse_y = 0;
    for (let i = 0; i < resizers.length; i++) {
        const currentResizer = resizers[i];
        currentResizer.addEventListener('mousedown', function(e) {
            e.preventDefault();
            original_width = parseFloat(getComputedStyle(elmnt, null).getPropertyValue('width').replace('px', ''));
            original_height = parseFloat(getComputedStyle(elmnt, null).getPropertyValue('height').replace('px', ''));
            original_x = elmnt.getBoundingClientRect().left;
            original_y = elmnt.getBoundingClientRect().top;
            original_mouse_x = e.pageX;
            original_mouse_y = e.pageY;
            if (currentResizer.classList.contains('br')) window.addEventListener('mousemove', resizeBottomRight);
            else if (currentResizer.classList.contains('bl')) window.addEventListener('mousemove', resizeBottomLeft);
            window.addEventListener('mouseup', stopResize);
        });
        function resizeBottomRight(e) {
            const width = original_width + (e.pageX - original_mouse_x);
            const height = original_height + (e.pageY - original_mouse_y);
            if (width > 200) elmnt.style.width = width + 'px';
            if (height > 150) elmnt.style.height = height + 'px';
        }
        function resizeBottomLeft(e) {
            const width = original_width - (e.pageX - original_mouse_x);
            const height = original_height + (e.pageY - original_mouse_y);
            const newLeft = original_x + (e.pageX - original_mouse_x);
            if (width > 200) {
                elmnt.style.width = width + 'px';
                elmnt.style.left = newLeft + 'px';
            }
            if (height > 150) elmnt.style.height = height + 'px';
        }
        function stopResize() {
            window.removeEventListener('mousemove', resizeBottomRight);
            window.removeEventListener('mousemove', resizeBottomLeft);
        }
    }
}

document.addEventListener("DOMContentLoaded", () => {
    setupDropdown('.theme-select', applyTheme);
    function setupDropdown(wrapperSelector, callback) {
        const wrapper = document.querySelector(wrapperSelector);
        if (!wrapper) return;
        const selectBox = wrapper.querySelector('.custom-select');
        const trigger = wrapper.querySelector('.custom-select__trigger');
        const triggerText = trigger.querySelector('span');
        const options = wrapper.querySelectorAll('.custom-option');
        selectBox.addEventListener('click', function() { this.classList.toggle('open'); });
        options.forEach(option => {
            option.addEventListener('click', function(e) {
                e.stopPropagation();
                options.forEach(opt => opt.classList.remove('selected'));
                this.classList.add('selected');
                triggerText.textContent = this.textContent;
                selectBox.classList.remove('open');
                const val = this.getAttribute('data-value');
                if (callback) callback(val);
            });
        });
        window.addEventListener('click', function(e) { if (!wrapper.contains(e.target)) selectBox.classList.remove('open'); });
    }
    
    function applyTheme(theme) {
        const body = document.body;
        if (theme === 'light') {
            body.classList.remove('dark-mode');
            isDarkMode = false;
            fgColor = 20; bgColor = 244;
            if (!isGradientMode) {
                colorMono = color('#000000');
                if(document.getElementById('picker-mono')) document.getElementById('picker-mono').value = '#000000';
            }
        } else {
            body.classList.add('dark-mode');
            isDarkMode = true;
            fgColor = 255; bgColor = 0;
            if (!isGradientMode) {
                colorMono = color('#ffffff');
                if(document.getElementById('picker-mono')) document.getElementById('picker-mono').value = '#ffffff';
            }
        }
        if (pgHands) pgHands.clear();
    }
});