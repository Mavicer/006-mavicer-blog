---
title: "RM串口考核学习记录"
date: "2026-12-04"
category: "学习总结"
tags: ["Linux", "串口", "C语言", "GitHub"]
excerpt: "该文章记录串口考核的git与学习过程，桌面端显示效果更好，不建议移动端查看"
published: true
sort_order: 92
---

```c
#include <stdio.h>      //用来输出信息
#include <fcntl.h>      //打开串口
#include <unistd.h>     //关闭串口，发送和接收数据

int serialnum;        //保存打开串口时返回的整数

int main(void)
{
    //先打开串口，设置为可读可写
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    if(serialnum == -1)
    {
        printf("串口打开失败\n");
        return 1;
    }
    else
    {
        printf("串口打开成功，编号为%d\n", serialnum);
    }

    close(serialnum);

    return 0;
}
```

阶段一引入了两个比较陌生的新库，第一个 `{c} <fcntl.h>` ，全称 File Control（文件控制），这个头文件主要提供文件的打开、访问方式设置、文件描述符控制等功能。本阶段中只需要使用文件打开 `{c} open()` ：`{c} serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);` ——打开文件 `{c} /dev/pts/1` ，设置为可读可写，且不将其设为控制终端，将返回值储存到`{c} serialnum`里备用。

第二个 `{c} <unistd.h>` 全称 UNIX Standard（UNIX 标准接口），这个头文件提供了许多与操作系统交互的基础函数，例如文件读写、进程管理、程序休眠等。本阶段也只用到一个新功能：`{c} close()`：`{c} close(serialnum);` ——通过之前 `{c} open()` 获得的返回值 `{c} serialnum`  关闭对应的串口。

阶段一实现了最基础的串口打开与关闭功能，并 `{c} printf` 串口的打开状态方便调试。

<!-- next-version -->

```c added=4,7,13,15,16,17,18,19,20,21,22,24,26,28
#include <stdio.h>   
#include <fcntl.h>      
#include <unistd.h>     
#include <stdint.h>     //使用固定长度的整数类型

int serialnum;
uint8_t requestnum = 1;    //从1开始的请求序号，范围0～255，占据一字节，刚好放在帧里占一格

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];   //保存每帧的请求指令

    frame1[0] = 0xA5;
    frame1[1] = 0x5A;        //俩固定帧头
    frame1[2] = 0x03;        //固定协议版本
    frame1[3] = 0x01;        //固定指令：获取初始参数
    frame1[4] = requestnum;
    frame1[5] = 0x00;        //载荷长度，当前为0
    frame1[6] = 0;
    frame1[7] = 0;           //还没算的crc

    for (int i = 0; i < 8; i++)
    {
        printf("%02X ", frame1[i]);  //以大写十六进制输出，至少输出两位，不足时补零
    }
    printf("\n");

    close(serialnum);

    return 0;
}
```

阶段二引入了一个新库 `{c} <stdint.h>` ，全称 Standard Integer（标准整数类型） ，用于提供具有明确位数的整数类型。为什么不直接用 `{c} int` ？因为串口通信协议严格规定了每项数据占用多少字节，而 `{c} uint8_t` 刚好占用一个字节，便于创建数据帧。例如 `{c} uint8_t frame1[8];` 定义了一个包含8个元素的无符号整数数组，用于存放获取初始参数的请求数据帧。

阶段二构建了初始请求数据帧的结构，还未完全填充，并用十六进制 `{c} printf` 了整帧以便调试，类似`{c} A5 5A 03 01 01 00 00 00`

<!-- next-version -->

```c added=9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,43,45,46,54,56,57,58,59,60,61,62,63
#include <stdio.h>      
#include <fcntl.h>      
#include <unistd.h>     
#include <stdint.h>     

int serialnum;             //保存打开串口时返回的整数
uint8_t requestnum = 1;    //从1开始的请求序号，范围0～255

uint16_t jisuanCRC(uint8_t data[], int len)
{
    uint16_t crc = 0xFFFF;   //根据协议规定，CRC的初始值为 0xFFFF。
    for (int i = 0; i < len; i++)   //每字节
    {
        crc ^= data[i] << 8;    //左移八位和crc异或
        for(int j = 0; j < 8; j++)
        {
            if(crc & 0x8000)
            {
                crc = (crc << 1) ^ 0x1021;
            }
            else
            {
                crc <<= 1;
            }
        }
    }
    return crc;
}

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];

    frame1[0] = 0xA5;
    frame1[1] = 0x5A; 
    frame1[2] = 0x03;  
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;      

    uint16_t crc = jisuanCRC(&frame1[2], 4);

    frame1[6] = crc & 0xFF;  //16位校验码的低八位
    frame1[7] = crc >> 8;    //高八位

    for (int i = 0; i < 8; i++)
    {
        printf("%02X ", frame1[i]);  //以大写十六进制输出，至少输出两位，不足时补零
    }
    printf("\n");

    int bytenum = write(serialnum, frame1, 8);
    //向指定串口编号发送frame里的数据，发送8个字节，返回实际发送的字节数
    if(bytenum == 8)
    {
        printf("请求发送成功\n");
    }
    else
    {
        printf("请求发送失败\n");
    }

    close(serialnum);

    return 0;
}
```

阶段三加入了两个新功能，分别是上一阶段未做的CRC校验码计算与第一个数据帧的发送和检查。由于校验码未来的每一个数据帧都需要计算，因此直接封装成函数方便调用。例如，在主函数调用 `{c} uint16_t crc = jisuanCRC(&frame1[2], 4);` 表示从 `{c} frame1[2]` 开始，对连续4个字节进行CRC计算。未来调用时在构建完数据帧主题是调用它，计算完得到的16位校验码拆分为两字节放在一帧的最后两格组成完整数据帧。

`{c} int bytenum = write(serialnum, frame1, 8);` 为第一次发送，即向指定串口发送`{c} frame1`里8个字节的数据，同时返回值储存在 `{c} bytenum` 里，如果返回值是8，说明整帧全部发出去了，否则就没完全发出去。

本阶段保留了数据帧 `{c} printf` 检查以观察是否正确组装，新增了发送是否成功的检查。

<!-- next-version -->

```c added=9,27,29,30,32,34,37,38,40,43,45,47
#include <stdio.h>      
#include <fcntl.h>      
#include <unistd.h>     
#include <stdint.h>     

int serialnum;            
uint8_t requestnum = 1;    

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];   //保存每帧的请求指令

    frame1[0] = 0xA5;
    frame1[1] = 0x5A;   
    frame1[2] = 0x03;   
    frame1[3] = 0x01;   
    frame1[4] = requestnum;
    frame1[5] = 0x00;    
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;  
    frame1[7] = crc >> 8;   

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);
        //如果第一次已经收到10个字节，第二次就相当于read(serialnum, &reply[10], 18)

        if(m <= 0)
            break;

        n += m;
    }

    printf("收到%d个字节\n", n);

    for (int i = 0; i < n; i++)
    {
        printf("%02X ", reply[i]);
    }

    printf("\n");

    close(serialnum);

    return 0;
}
```

阶段四在上一阶段的基础上，补充了第一个数据帧的接收与检查，由于回传时经常出现中断，无法整帧传回，因此添加了 `{c} while` 字段，在回传字节数未满预期值时，从中断的地方重新接收回传，直到攒够预期值，最终 `{c} printf` 出回传帧以便检查。

<!-- next-version -->

```c added=5,44,45,47,49,50,52,53,55,56,58,59,61,62
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>    //使用memcpy复制数据

int serialnum;
uint8_t requestnum = 1;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];

    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];

    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        printf("信标1粗测角度：%.1f\n", roughangle1);

        memcpy(&roughangle2, &reply[12], 4);
        printf("信标2粗测角度：%.1f\n", roughangle2);

        memcpy(&roughangle3, &reply[16], 4);
        printf("信标3粗测角度：%.1f\n", roughangle3);

        memcpy(&spinspeed, &reply[20], 4);
        printf("指针转速：%.1f\n", spinspeed);

        memcpy(&goal, &reply[24], 2);
        printf("光强门限：%u\n", goal);
    }

    close(serialnum);

    return 0;
}
```

第五阶段新引入了库 `{c} <string.h>` ，其中的 `{c} memcpy` 函数会在接下来帮大忙，该函数可以将指定内存地址处的数据复制到另一个内存地址，使用方式为 `{c} memcpy(目标地址, 来源地址, 复制的字节数)` ，例如这里的 `{c} memcpy(&roughangle1, &reply[8], 4);` 这样就可以把回传帧中的第八位开始的四个字节交由后续处理，这里是给了 `{c} printf` 用浮点数打印，即可获得可读的信标一粗测角度。

本阶段实现了第一次对回传数据的解析，并通过 `{c} printf` 输出解析结果以验证该方法的可行性。

<!-- next-version -->

```c added=56,58,60,61,62,63,64,65,67,69,71,72,74,76,77,78,79,80,81,82,83
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>

int serialnum;
uint8_t requestnum = 1;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];

    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];

    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        //构建旋转指令帧
        uint8_t spinframe[12];

        requestnum++;

        spinframe[0] = 0xA5;
        spinframe[1] = 0x5A;
        spinframe[2] = 0x03;
        spinframe[3] = 0x20;    //旋转指令
        spinframe[4] = requestnum;
        spinframe[5] = 0x04;    //载荷长度为4字节

        memcpy(&spinframe[6], &roughangle1, 4);

        uint16_t crc2 = jisuanCRC(&spinframe[2], 8);

        spinframe[10] = crc2 & 0xFF;
        spinframe[11] = crc2 >> 8;

        int bytenum = write(serialnum, spinframe, 12);

        if(bytenum == 12)
        {
            printf("旋转指令发送成功\n");
        }
        else
        {
            printf("旋转指令发送失败\n");
        }
    }

    close(serialnum);

    return 0;
}
```

第六阶段在上一阶段的基础上开始给下位机发送第一次旋转指令，按照考核程序规定在第四字节塞旋转指令，请求序号加一，由于旋转方位占据四字节，于是载荷长度`{c} 0x04`，最后计算`{c} crc`，放在最后两格，旋转指令就组装好了。最终用 `{c} bytenum`接收发送字节数，如果是12那就说明整帧发过去了。

<!-- next-version -->

```c added=68,71,73,75,77,79,80,82,85,87,89,92
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>

int serialnum;
uint8_t requestnum = 1;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];

    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];

    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        uint8_t spinframe[12];
        requestnum++;
        spinframe[0] = 0xA5;
        spinframe[1] = 0x5A;
        spinframe[2] = 0x03;
        spinframe[3] = 0x20;
        spinframe[4] = requestnum;
        spinframe[5] = 0x04;
        memcpy(&spinframe[6], &roughangle1, 4);
        uint16_t crc2 = jisuanCRC(&spinframe[2], 8);
        spinframe[10] = crc2 & 0xFF;
        spinframe[11] = crc2 >> 8;

        write(serialnum, spinframe, 12);

        //接收旋转指令应答帧
        uint8_t reply2[17];

        int n2 = 0;

        while(n2 < 17)
        {
            int m = read(serialnum, reply2 + n2, 17 - n2);

            if(m <= 0)
                break;

            n2 += m;
        }

        printf("旋转指令应答：%d个字节\n", n2);

        for(int i = 0; i < n2; i++)
        {
            printf("%02X ", reply2[i]);
        }

        printf("\n");
    }

    close(serialnum);

    return 0;
}
```

第七阶段在上一阶段的基础上补充了旋转指令应答帧的接收，接收方式与第四阶段基本相同，只不过旋转指令的应答帧长度为17字节，因此新建了一个具有17个元素的 `{c} uint8_t` 数组 `{c} reply2` 用于储存回传数据，并通过 `{c} printf` 输出接收到的字节数及整帧内容，以验证下位机是否对旋转指令作出了应答，同样的，为了应对不完整回传，依旧加上了`{c} while`以获取整帧回传。

<!-- next-version -->

```c added=84,87,89,91,92,93,94,95,96,98,100,101,103,105,107,109,110,111,112
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>

int serialnum;
uint8_t requestnum = 1;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];

    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];

    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        uint8_t spinframe[12];
        requestnum++;
        spinframe[0] = 0xA5;
        spinframe[1] = 0x5A;
        spinframe[2] = 0x03;
        spinframe[3] = 0x20;
        spinframe[4] = requestnum;
        spinframe[5] = 0x04;
        memcpy(&spinframe[6], &roughangle1, 4);
        uint16_t crc2 = jisuanCRC(&spinframe[2], 8);
        spinframe[10] = crc2 & 0xFF;
        spinframe[11] = crc2 >> 8;

        write(serialnum, spinframe, 12);

        uint8_t reply2[17];

        int n2 = 0;

        while(n2 < 17)
        {
            int m = read(serialnum, reply2 + n2, 17 - n2);

            if(m <= 0)
                break;

            n2 += m;
        }

        sleep(4);    //等待指针完成旋转

        //构建采样指令帧
        uint8_t sampleframe[8];

        requestnum++;

        sampleframe[0] = 0xA5;
        sampleframe[1] = 0x5A;
        sampleframe[2] = 0x03;
        sampleframe[3] = 0x02;    //采样指令
        sampleframe[4] = requestnum;
        sampleframe[5] = 0x00;    //无载荷

        uint16_t crc3 = jisuanCRC(&sampleframe[2], 4);

        sampleframe[6] = crc3 & 0xFF;
        sampleframe[7] = crc3 >> 8;

        int bytenum = write(serialnum, sampleframe, 8);

        if(bytenum == 8)
        {
            printf("采样指令发送成功\n");
        }
        else
        {
            printf("采样指令发送失败\n");
        }
    }

    close(serialnum);

    return 0;
}
```

第八阶段开始尝试向下位机发送第一次采样指令，以获取指针当前位置的实际角度及三个信标的光强。由于收到旋转指令的应答时，指针不一定已经完成旋转，因此在发送采样指令之前使用了 `{c} <unistd.h>` 中的 `{c} sleep` 函数，`{c} sleep(4)` 即让程序暂停运行四秒，等待指针完成旋转。采样指令帧的结构与最开始获取初始参数的请求帧基本相同，均不需要载荷，整帧长度为8字节，只需要将指令类型改为`{c} 0x02`，请求序号加一，再重新计算CRC即可。本阶段实现了采样指令的构建与发送，下一阶段将接收并解析采样指令的应答帧。

<!-- next-version -->

```c added=100,103,105,107,109,111,112,114,118,119,120,121,123,125,126,127,128,129,131,133,134,135,136,137,138
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>

int serialnum;
uint8_t requestnum = 1;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];

    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];

    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        uint8_t spinframe[12];
        requestnum++;
        spinframe[0] = 0xA5;
        spinframe[1] = 0x5A;
        spinframe[2] = 0x03;
        spinframe[3] = 0x20;
        spinframe[4] = requestnum;
        spinframe[5] = 0x04;
        memcpy(&spinframe[6], &roughangle1, 4);
        uint16_t crc2 = jisuanCRC(&spinframe[2], 8);
        spinframe[10] = crc2 & 0xFF;
        spinframe[11] = crc2 >> 8;

        write(serialnum, spinframe, 12);

        uint8_t reply2[17];

        int n2 = 0;

        while(n2 < 17)
        {
            int m = read(serialnum, reply2 + n2, 17 - n2);

            if(m <= 0)
                break;

            n2 += m;
        }

        sleep(4);

        uint8_t sampleframe[8];

        requestnum++;

        sampleframe[0] = 0xA5;
        sampleframe[1] = 0x5A;
        sampleframe[2] = 0x03;
        sampleframe[3] = 0x02;
        sampleframe[4] = requestnum;
        sampleframe[5] = 0x00;
        uint16_t crc3 = jisuanCRC(&sampleframe[2], 4);
        sampleframe[6] = crc3 & 0xFF;
        sampleframe[7] = crc3 >> 8;

        write(serialnum, sampleframe, 8);

        //接收采样应答帧
        uint8_t reply3[26];

        int n3 = 0;

        while(n3 < 26)
        {
            int m = read(serialnum, reply3 + n3, 26 - n3);

            if(m <= 0)
                break;

            n3 += m;
        }

        //定义需要储存的采样数据
        uint16_t samplenum;
        float actualangle;
        uint16_t light1, light2, light3;
        uint8_t spinstate;

        if(n3 == 26)
        {
            memcpy(&samplenum, &reply3[6], 2);
            memcpy(&actualangle, &reply3[8], 4);
            memcpy(&light1, &reply3[16], 2);
            memcpy(&light2, &reply3[18], 2);
            memcpy(&light3, &reply3[20], 2);

            spinstate = reply3[22];

            printf("采样编号：%u\n", samplenum);
            printf("实际角度：%.1f\n", actualangle);
            printf("信标1光强：%u\n", light1);
            printf("信标2光强：%u\n", light2);
            printf("信标3光强：%u\n", light3);
            printf("旋转状态：%u\n", spinstate);
        }
    }

    close(serialnum);

    return 0;
}
```

第九阶段在上一阶段的基础上补充了采样应答帧的接收与解析，依旧采用之前的 `{c} while` 循环接收方法，直到攒够完整的26字节应答帧。随后仿照第五阶段解析初始参数的方法，通过 `{c} memcpy` 将回传帧中的采样编号、实际角度以及三个信标的光强分别储存到对应的变量中。需要注意的是，旋转状态 `{c} spinstate` 为 `{c} uint8_t` 类型，本身只占据一个字节，因此无需使用 `{c} memcpy`，直接将 `{c} reply3[22]` 赋值给它即可。
本阶段完成了第一次完整的采样操作，并通过 `{c} printf` 输出各项采样数据以便检查。至此，程序已经能够获取初始参数、控制指针旋转以及获取采样数据，但在实际调试过程中发现，如果下位机没有返回应答，程序就会一直卡在 `{c} read` 函数处，下一阶段将尝试解决应答超时及请求重发的问题。

<!-- next-version -->

```c added=6,72,74,78,79,80,81,83,84,85,86,87,97,98,99,100,101,122,126,127,128,129,131,132,133,134,135
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>      //等待串口返回数据，避免一直卡住

int serialnum;
uint8_t requestnum = 1;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        uint8_t spinframe[12];
        requestnum++;
        spinframe[0] = 0xA5;
        spinframe[1] = 0x5A;
        spinframe[2] = 0x03;
        spinframe[3] = 0x20;
        spinframe[4] = requestnum;
        spinframe[5] = 0x04;
        memcpy(&spinframe[6], &roughangle1, 4);
        uint16_t crc2 = jisuanCRC(&spinframe[2], 8);
        spinframe[10] = crc2 & 0xFF;
        spinframe[11] = crc2 >> 8;

        write(serialnum, spinframe, 12);

        uint8_t reply2[17];
        int n2 = 0;

        struct pollfd p = {serialnum, POLLIN, 0};

        int chongfa = 0;

        while(n2 < 17)
        {
            if(poll(&p, 1, 1000) == 0)
            {
                if(n2 != 0 || chongfa >= 3)
                    break;

                printf("旋转应答超时，重新发送\n");
                write(serialnum, spinframe, 12);
                chongfa++;
                continue;
            }

            int m = read(serialnum, reply2 + n2, 17 - n2);

            if(m <= 0)
                break;

            n2 += m;
        }

        if(n2 != 17)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        uint8_t sampleframe[8];
        requestnum++;
        sampleframe[0] = 0xA5;
        sampleframe[1] = 0x5A;
        sampleframe[2] = 0x03;
        sampleframe[3] = 0x02;
        sampleframe[4] = requestnum;
        sampleframe[5] = 0x00;
        uint16_t crc3 = jisuanCRC(&sampleframe[2], 4);
        sampleframe[6] = crc3 & 0xFF;
        sampleframe[7] = crc3 >> 8;

        write(serialnum, sampleframe, 8);

        uint8_t reply3[26];
        int n3 = 0;

        chongfa = 0;

        while(n3 < 26)
        {
            if(poll(&p, 1, 1000) == 0)
            {
                if(n3 != 0 || chongfa >= 3)
                    break;

                printf("采样应答超时，重新发送\n");
                write(serialnum, sampleframe, 8);
                chongfa++;
                continue;
            }

            int m = read(serialnum, reply3 + n3, 26 - n3);

            if(m <= 0)
                break;

            n3 += m;
        }

        uint16_t samplenum;
        float actualangle;
        uint16_t light1, light2, light3;
        uint8_t spinstate;

        if(n3 == 26)
        {
            memcpy(&samplenum, &reply3[6], 2);
            memcpy(&actualangle, &reply3[8], 4);
            memcpy(&light1, &reply3[16], 2);
            memcpy(&light2, &reply3[18], 2);
            memcpy(&light3, &reply3[20], 2);
            spinstate = reply3[22];
        }
    }

    close(serialnum);

    return 0;
}
```

第十阶段主要解决了前面调试过程中遇到的一个问题，即有时下位机没有返回应答，导致程序一直卡在 `{c} read` 函数处。为此引入了一个新库 `{c} <poll.h>`，其中的 `{c} poll` 函数可以在读取数据之前检查指定的文件描述符是否有数据可读，并设置最长等待时间。
首先通过 `{c} struct pollfd p = {serialnum, POLLIN, 0};` 设置需要监听的串口及监听的事件，其中 `{c} POLLIN` 表示监听是否有数据可读。随后在每次 `{c} read` 之前调用 `{c} poll(&p, 1, 1000)`，其中第二个参数表示监听一个文件描述符，第三个参数表示最长等待1000毫秒，如果超时仍然没有数据可读，`{c} poll` 就会返回0。
如果超时时尚未收到任何字节，就将原来的请求帧重新发送一次，同时令 `{c} chongfa` 自增，最多允许重发三次。由于重发的是同一条请求，因此不需要改变请求序号。如果已经收到部分数据后又发生超时，则直接退出接收循环，以免重新发送后新旧应答帧混在一起。
本阶段将超时重发机制加入了旋转和采样指令的接收过程中，至此，旋转和采样的基本功能已经实现，而在接下来的校准过程中需要反复进行这两项操作，因此下一阶段可以开始对旋转功能进行封装。

<!-- next-version -->

```c added=13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,102,127,128
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)    //只需要一个自变量角度，目的是转到指定位置，完成返回1，失败返回0
{
    uint8_t spinframe[12];
    requestnum++;
    spinframe[0] = 0xA5;
    spinframe[1] = 0x5A;
    spinframe[2] = 0x03;
    spinframe[3] = 0x20;
    spinframe[4] = requestnum;
    spinframe[5] = 0x04;
    memcpy(&spinframe[6], &jiaodu, 4);
    uint16_t crc2 = jisuanCRC(&spinframe[2], 8);
    spinframe[10] = crc2 & 0xFF;
    spinframe[11] = crc2 >> 8;

    int bytenum = write(serialnum, spinframe, 12);

    if(bytenum != 12)
        return 0;

    uint8_t reply2[17];
    int n2 = 0;

    struct pollfd p = {serialnum, POLLIN, 0};
    int chongfa = 0;

    while(n2 < 17)    //超时重传
    {
        if(poll(&p, 1, 1000) == 0)
        {
            if(n2 != 0 || chongfa >= 3)
                return 0;

            printf("旋转应答超时，重新发送\n");
            write(serialnum, spinframe, 12);
            chongfa++;
            continue;
        }
        int m = read(serialnum, reply2 + n2, 17 - n2);    //应对半帧回传问题

        if(m <= 0)
            return 0;

        n2 += m;
    }
    return 1;
}

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        if(spin(roughangle1) == 0)    //按照返回参数调用旋转函数完成旋转
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        uint8_t sampleframe[8];
        requestnum++;
        sampleframe[0] = 0xA5;
        sampleframe[1] = 0x5A;
        sampleframe[2] = 0x03;
        sampleframe[3] = 0x02;
        sampleframe[4] = requestnum;
        sampleframe[5] = 0x00;
        uint16_t crc3 = jisuanCRC(&sampleframe[2], 4);
        sampleframe[6] = crc3 & 0xFF;
        sampleframe[7] = crc3 >> 8;

        write(serialnum, sampleframe, 8);

        uint8_t reply3[26];
        int n3 = 0;

        struct pollfd p = {serialnum, POLLIN, 0};
        int chongfa = 0;

        while(n3 < 26)
        {
            if(poll(&p, 1, 1000) == 0)
            {
                if(n3 != 0 || chongfa >= 3)
                    break;

                printf("采样应答超时，重新发送\n");
                write(serialnum, sampleframe, 8);
                chongfa++;
                continue;
            }

            int m = read(serialnum, reply3 + n3, 26 - n3);

            if(m <= 0)
                break;

            n3 += m;
        }

        uint16_t samplenum;
        float actualangle;
        uint16_t light1, light2, light3;
        uint8_t spinstate;

        if(n3 == 26)
        {
            memcpy(&samplenum, &reply3[6], 2);
            memcpy(&actualangle, &reply3[8], 4);
            memcpy(&light1, &reply3[16], 2);
            memcpy(&light2, &reply3[18], 2);
            memcpy(&light3, &reply3[20], 2);
            spinstate = reply3[22];
        }
    }

    close(serialnum);

    return 0;
}
```

第十一阶段开始对已有代码进行封装，由于接下来寻找三个信标的过程中需要反复控制指针旋转，而每次发送旋转指令时，除了请求序号、目标角度及CRC校验码，其余数据帧的组成部分均相同，因此将主函数中旋转指令的构建、发送、应答接收及超时重发部分全部提取出来，封装为 `{c} spin` 函数。该函数只需要传入一个 `{c} float` 类型的目标角度，如果成功发送旋转指令并收到完整的应答帧，则返回1，否则返回0。
至此，原先主函数中几十行用于控制指针旋转的代码，已经可以通过调用 `{c} spin(roughangle1)` 来完成，可以减少后续开发中可能出现的大量重复代码。下一阶段将以同样的方法对采样功能进行封装。

<!-- next-version -->

```c added=17,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,124,126,127
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()    //无需传入参数，采样成功返回1，失败返回0
{
    uint8_t sampleframe[8];
    requestnum++;
    sampleframe[0] = 0xA5;
    sampleframe[1] = 0x5A;
    sampleframe[2] = 0x03;
    sampleframe[3] = 0x02;
    sampleframe[4] = requestnum;
    sampleframe[5] = 0x00;
    uint16_t crc3 = jisuanCRC(&sampleframe[2], 4);
    sampleframe[6] = crc3 & 0xFF;
    sampleframe[7] = crc3 >> 8;

    int bytenum = write(serialnum, sampleframe, 8);

    if(bytenum != 8)
        return 0;

    uint8_t reply3[26];
    int n3 = 0;

    struct pollfd p = {serialnum, POLLIN, 0};
    int chongfa = 0;

    while(n3 < 26)
    {
        if(poll(&p, 1, 1000) == 0)
        {
            if(n3 != 0 || chongfa >= 3)
                return 0;

            write(serialnum, sampleframe, 8);
            printf("采样应答超时，重新发送\n");
            chongfa++;
            continue;
        }

        int m = read(serialnum, reply3 + n3, 26 - n3);

        if(m <= 0)
            return 0;

        n3 += m;
    }

    memcpy(&samplenum, &reply3[6], 2);
    memcpy(&actualangle, &reply3[8], 4);
    memcpy(&light1, &reply3[16], 2);
    memcpy(&light2, &reply3[18], 2);
    memcpy(&light3, &reply3[20], 2);
    spinstate = reply3[22];    //把需要的数据都采样回来了，放进全局变量

    return 1;
}

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        if(spin(roughangle1) == 0)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        if(sample() == 1)    //转完一次就采样，得到的数据留给后面校准
        {
            printf("实际角度：%.1f\n", actualangle);
            printf("信标1光强：%u\n", light1);
        }
    }

    close(serialnum);

    return 0;
}
```

第十二阶段仿照上一阶段封装旋转函数的方式，将采样指令帧的构建、发送、应答接收、超时重发以及采样数据的解析全部提取出来，封装为 `{c} sample` 函数。与 `{c} spin` 函数不同的是，采样操作只需要获取指针当前位置的相关数据，因此不需要传入任何参数，采样成功返回1，失败返回0。由于采样一次需要获得多个数据，而这些数据在后续的校准及底片提交过程中均需要使用，因此将原先定义在主函数中的 `{c} samplenum`、`{c} actualangle`、`{c} light1`、`{c} light2`、`{c} light3` 及 `{c} spinstate` 全部改为全局变量，每次调用 `{c} sample` 函数成功后，就会更新这些变量中储存的采样数据。

本阶段通过 `{c} printf` 输出实际角度及第一个信标的光强，以验证封装后的采样函数能否正常工作。

<!-- next-version -->

```c added=19,72,73,74,76,77,78
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        if(spin(roughangle1) == 0)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        if(sample() == 1)
        {
            float delta = (1000 - light1) / 20.0f;
            float option1 = actualangle - delta;
            float option2 = actualangle + delta;

            printf("角度偏差：%.1f\n", delta);
            printf("可能位置1：%.1f\n", option1);
            printf("可能位置2：%.1f\n", option2);
        }
    }

    close(serialnum);

    return 0;
}
```

根据考核说明中光强与角度偏差之间的关系，信标正对指针时的光强为1000，角度每偏离一度，光强就下降20，因此可以通过测得的光强反推出当前指针位置与信标真实位置之间的角度偏差。如果一次采样得到此时光强800，那么显然偏差为（1000-800）/ 20 ‎ = 10度，那么只需要尝试旋转到当前角度-10度，看对不对，如果不对则粗测角度+10度，肯定有一个对的。下一阶段将调用之前封装好的 `{c} spin` 和 `{c} sample` 函数，尝试转向第一个可能位置并重新采样，以验证该位置是否正确。

<!-- next-version -->

```c added=76,77,79,80,81,83,84,85,86,87,88,90,91,92,93
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        if(spin(roughangle1) == 0)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        if(sample() == 1)
        {
            float delta = (1000 - light1) / 20.0f;
            float option1 = actualangle - delta;
            float option2 = actualangle + delta;

            spin(option1);    //转到第一个可能角度
            sleep(4);

            if(sample() == 1)     //采样一下
            {
                printf("新角度%.1f,新光强%u\n", actualangle, light1);

                if(light1 >= goal && spinstate == 0)    //看对不对
                {
                    printf("ok\n");
                }
                else
                {
                    //第一个位置不达标，尝试第二个位置
                    spin(option2);
                    sleep(2);
                }
            }
        }
    }

    close(serialnum);

    return 0;
}
```

直接调用之前封装好的 `{c} spin` 函数，将 `{c} option1` 作为目标角度传入，等待四秒后再次调用 `{c} sample` 函数完成采样。由于采样函数会自动更新全局变量中的数据，因此只需要判断此时的 `{c} light1` 是否大于等于光强门限 `{c} goal`，同时 `{c} spinstate` 是否为0（指针处于静止状态），如果两个条件同时满足，则说明校准达标，输出 `{c} ok`，否则尝试第二个可能值，因为这两个肯定有一个是对的，所以肯定最终能达标。

<!-- next-version -->

```c added=81,86,87,88,89,91,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,113,115,116,118
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        if(spin(roughangle1) == 0)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        if(sample() == 1)
        {
            float delta = (1000 - light1) / 20.0f;
            float option1 = actualangle - delta;
            float option2 = actualangle + delta;

            spin(option1);
            sleep(4);

            if(sample() == 1)
            {
                if(light1 < goal || spinstate != 0)    //第一次猜错了，转到第二个可能，保证spinstate处于静止
                {
                    spin(option2);
                    sleep(2);

                    if(sample() == 0)
                    {
                        close(serialnum);
                        return 1;
                    }
                }

                if(light1 >= goal && spinstate == 0)
                {
                    //构建底片提交指令帧
                    uint8_t submitframe[18];
                    requestnum++;
                    submitframe[0] = 0xA5;
                    submitframe[1] = 0x5A;
                    submitframe[2] = 0x03;
                    submitframe[3] = 0x30;
                    submitframe[4] = requestnum;
                    submitframe[5] = 0x0A;
                    submitframe[6] = 1;    //提交一条底片记录
                    memcpy(&submitframe[7], &samplenum, 2);
                    submitframe[9] = 1;    //信标编号
                    memcpy(&submitframe[10], &actualangle, 4);
                    memcpy(&submitframe[14], &light1, 2);
                    uint16_t crc4 = jisuanCRC(&submitframe[2], 14);
                    submitframe[16] = crc4 & 0xFF;
                    submitframe[17] = crc4 >> 8;

                    int bytenum = write(serialnum, submitframe, 18);

                    if(bytenum == 18)
                        printf("底片发送成功\n");
                    else
                        printf("底片发送失败\n");
                }
            }
        }
    }

    close(serialnum);

    return 0;
}
```

第十五阶段在完成第一个信标的校准后开始构建底片提交指令帧，由于之前封装的 `{c} sample` 函数已经将所需的采样数据全部储存到了全局变量中，因此这里直接使用 `{c} memcpy` 将对应的数据填入提交帧即可。本阶段实现了第一次底片提交指令的构建与发送，下一阶段将接收提交应答帧，验证底片是否成功留档。

<!-- next-version -->

```c added=112,115,116,118,119,120,122,123,125,126,128,130,131,132,133,135
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        if(spin(roughangle1) == 0)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        if(sample() == 1)
        {
            float delta = (1000 - light1) / 20.0f;
            float option1 = actualangle - delta;
            float option2 = actualangle + delta;

            spin(option1);
            sleep(4);

            if(sample() == 1)
            {
                if(light1 < goal || spinstate != 0)
                {
                    spin(option2);
                    sleep(2);

                    if(sample() == 0)
                    {
                        close(serialnum);
                        return 1;
                    }
                }

                if(light1 >= goal && spinstate == 0)
                {
                    uint8_t submitframe[18];
                    requestnum++;
                    submitframe[0] = 0xA5;
                    submitframe[1] = 0x5A;
                    submitframe[2] = 0x03;
                    submitframe[3] = 0x30;
                    submitframe[4] = requestnum;
                    submitframe[5] = 0x0A;
                    submitframe[6] = 1;
                    memcpy(&submitframe[7], &samplenum, 2);
                    submitframe[9] = 1;
                    memcpy(&submitframe[10], &actualangle, 4);
                    memcpy(&submitframe[14], &light1, 2);
                    uint16_t crc4 = jisuanCRC(&submitframe[2], 14);
                    submitframe[16] = crc4 & 0xFF;
                    submitframe[17] = crc4 >> 8;

                    write(serialnum, submitframe, 18);

                    //接收底片提交应答帧
                    uint8_t reply4[11];
                    int n4 = 0;

                    while(n4 < 11)
                    {
                        int m = read(serialnum, reply4 + n4, 11 - n4);

                        if(m <= 0)
                            break;

                        n4 += m;
                    }

                    printf("底片提交应答：%d个字节\n", n4);

                    for(int i = 0; i < n4; i++)
                    {
                        printf("%02X ", reply4[i]);
                    }

                    printf("\n");
                }
            }
        }
    }

    close(serialnum);

    return 0;
}
```

第十六阶段在上一阶段的基础上补充了底片提交应答帧的接收，接收方式与之前几次基本相同，只不过底片提交的应答帧长度为11字节，因此新建了一个具有11个元素的 `{c} uint8_t` 数组 `{c} reply4` 用于储存回传数据，并通过 `{c} printf` 输出整帧内容以便检查。结合考核程序界面中显示的得分，即可验证底片是否成功留档。至此，第一个信标从获取粗测角度、旋转、采样、校准到底片提交的完整流程已经实现。由于剩余两个信标同样需要进行底片提交，因此下一阶段将对底片提交功能进行封装。

<!-- next-version -->

```c added=21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,130
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()···（折叠）

void submit(uint8_t xinbiao, uint16_t xinbiaolight)    //该函数完成提交操作，不需要返回值，只需要确定是第几个新标就行
{
    uint8_t submitframe[18];
    requestnum++;
    submitframe[0] = 0xA5;
    submitframe[1] = 0x5A;
    submitframe[2] = 0x03;
    submitframe[3] = 0x30;
    submitframe[4] = requestnum;
    submitframe[5] = 0x0A;
    submitframe[6] = 1;
    memcpy(&submitframe[7], &samplenum, 2);
    submitframe[9] = xinbiao;
    memcpy(&submitframe[10], &actualangle, 4);
    memcpy(&submitframe[14], &xinbiaolight, 2);
    uint16_t crc = jisuanCRC(&submitframe[2], 14);
    submitframe[16] = crc & 0xFF;
    submitframe[17] = crc >> 8;

    write(serialnum, submitframe, 18);

    uint8_t reply4[11];
    int n4 = 0;

    while(n4 < 11)
    {
        int m = read(serialnum, reply4 + n4, 11 - n4);

        if(m <= 0)
            break;

        n4 += m;
    }
}

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        if(spin(roughangle1) == 0)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        if(sample() == 1)
        {
            float delta = (1000 - light1) / 20.0f;
            float option1 = actualangle - delta;
            float option2 = actualangle + delta;

            spin(option1);
            sleep(4);

            if(sample() == 1)
            {
                if(light1 < goal || spinstate != 0)
                {
                    spin(option2);
                    sleep(2);

                    if(sample() == 0)
                    {
                        close(serialnum);
                        return 1;
                    }
                }

                if(light1 >= goal && spinstate == 0)
                {
                    submit(1, light1);
                }
            }
        }
    }

    close(serialnum);

    return 0;
}
```

第十七阶段仿照之前封装旋转及采样函数的方式，将底片提交指令帧的构建、发送及应答接收全部提取出来，封装为 `{c} submit` 函数。由于每次提交底片时对应的信标编号及光强不同，因此该函数需要传入两个参数，分别为 `{c} uint8_t` 类型的信标编号 `{c} xinbiao` 和 `{c} uint16_t` 类型的信标光强 `{c} xinbiaolight`，而采样编号及实际角度已经储存在全局变量中，无需另外传入。原先主函数中几十行用于底片提交的代码已经可以通过 `{c} submit(1, light1)` 一行代码代替。目前旋转、采样、底片提交三个基础功能均已完成封装，第一个信标的完整解题流程也已经实现，接下来只需要依葫芦画瓢完成剩余两个信标的校准与提交即可。

<!-- next-version -->

```c added=21,104,106,107,110,112,114,115,116,118,119,121,122,123,124,125,126,128,129,130,131,133,135,136,137,138,139,140,143,144,145,146,147,149,151,152,153,154,155,157,158,160,161,162,163,164,165,167,168,169,170,171,172,174,175,176,177,178,179
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()···（折叠）

void submit(uint8_t xinbiao, uint16_t xinbiaolight)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        //信标1
        if(spin(roughangle1) == 0)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        if(sample() == 1)
        {
            float delta = (1000 - light1) / 20.0f;
            float option1 = actualangle - delta;
            float option2 = actualangle + delta;

            spin(option1);
            sleep(4);

            if(sample() == 1)
            {
                if(light1 < goal || spinstate != 0)
                {
                    spin(option2);
                    sleep(2);

                    if(sample() == 0)
                    {
                        close(serialnum);
                        return 1;
                    }
                }

                if(light1 >= goal && spinstate == 0)
                {
                    submit(1, light1);
                }
            }
        }

        //信标2
        if(spin(roughangle2) == 0)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        if(sample() == 1)
        {
            float delta = (1000 - light2) / 20.0f;
            float option1 = actualangle - delta;
            float option2 = actualangle + delta;

            spin(option1);
            sleep(4);

            if(sample() == 1)
            {
                if(light2 < goal || spinstate != 0)
                {
                    spin(option2);
                    sleep(2);

                    if(sample() == 0)
                    {
                        close(serialnum);
                        return 1;
                    }
                }

                if(light2 >= goal && spinstate == 0)
                {
                    submit(2, light2);
                }
            }
        }

        //信标3
        if(spin(roughangle3) == 0)
        {
            close(serialnum);
            return 1;
        }

        sleep(4);

        if(sample() == 1)
        {
            float delta = (1000 - light3) / 20.0f;
            float option1 = actualangle - delta;
            float option2 = actualangle + delta;

            spin(option1);
            sleep(4);

            if(sample() == 1)
            {
                if(light3 < goal || spinstate != 0)
                {
                    spin(option2);
                    sleep(2);

                    if(sample() == 0)
                    {
                        close(serialnum);
                        return 1;
                    }
                }

                if(light3 >= goal && spinstate == 0)
                {
                    submit(3, light3);
                }
            }
        }
    }

    close(serialnum);

    return 0;
}
```

但凡长眼睛的都会发现三个新标的校准除了123不一样其他全一样，那么封装一下就可以很大的精简主函数

<!-- next-version -->

```c added=23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,120,121,122
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()···（折叠）

void submit(uint8_t xinbiao, uint16_t xinbiaolight)···（折叠）

void find(uint8_t xinbiao, float jiaodu, uint16_t goal)
{
    uint16_t xinbiaolight;

    spin(jiaodu);
    sleep(4);

    if(sample() == 1)
    {
        if(xinbiao == 1)
            xinbiaolight = light1;
        else if(xinbiao == 2)
            xinbiaolight = light2;
        else
            xinbiaolight = light3;    //分别对应三个信标

        float delta = (1000 - xinbiaolight) / 20.0f;
        float option1 = actualangle - delta;
        float option2 = actualangle + delta;

        spin(option1);
        sleep(4);

        if(sample() == 1)
        {
            if(xinbiao == 1)
                xinbiaolight = light1;
            else if(xinbiao == 2)
                xinbiaolight = light2;
            else
                xinbiaolight = light3;

            if(xinbiaolight < goal || spinstate != 0)
            {
                spin(option2);
                sleep(2);

                if(sample() == 0)
                    return;

                if(xinbiao == 1)
                    xinbiaolight = light1;
                else if(xinbiao == 2)
                    xinbiaolight = light2;
                else
                    xinbiaolight = light3;
            }

            if(xinbiaolight >= goal && spinstate == 0)
            {
                submit(xinbiao, xinbiaolight);
            }
        }
    }
}

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        find(1, roughangle1, goal);
        find(2, roughangle2, goal);
        find(3, roughangle3, goal);
    }

    close(serialnum);

    return 0;
}
```

第十九阶段对整个信标寻找、校准及底片提交的过程进行封装。观察上一阶段主函数中三段几乎完全相同的代码，可以发现，只需要确定信标编号、粗测角度以及光强门限，就可以完成对应信标的整个解题流程，因此将这三个数据作为 `{c} find` 函数的参数。在函数内部新建一个 `{c} uint16_t` 类型的变量 `{c} xinbiaolight`，每次采样完成后，根据传入的信标编号将对应信标的光强赋值给它，之后的角度偏差计算、位置验证及底片提交便可以统一使用该变量。需要注意的是，每次调用 `{c} sample` 函数后都需要重新为 `{c} xinbiaolight` 赋值，因为采样函数只会更新全局变量，而不会自动更新 `{c} xinbiaolight`。接下来只需要查询当前得分并发送最终确认指令。

<!-- next-version -->

```c added=23,72,73,74,75,76,77,79,81,83,85,87,88,90,93,95
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()···（折叠）

void submit(uint8_t xinbiao, uint16_t xinbiaolight)···（折叠）

void find(uint8_t xinbiao, float jiaodu, uint16_t goal)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        find(1, roughangle1, goal);
        find(2, roughangle2, goal);
        find(3, roughangle3, goal);
    }

    //构建得分查询指令帧--在初始帧基础上变一下就可以
    requestnum++;
    frame1[3] = 0x03;
    frame1[4] = requestnum;
    crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    n = 0;

    while(n < 22)
    {
        int m = read(serialnum, reply + n, 22 - n);

        if(m <= 0)
            break;

        n += m;
    }

    if(n == 22)
    {
        printf("当前得分：%u\n", reply[18]);
    }

    close(serialnum);

    return 0;
}
```

第二十阶段在完成三个信标的校准与底片提交后，向下位机发送得分查询指令。由于得分查询指令与最开始获取初始参数的指令一样不具有载荷，直接复用之前的 `{c} frame1` 即可，只需要将指令类型改为`{c} 0x03`，请求序号加一，再重新计算CRC。同样，由于得分查询的应答帧长度为22字节，而之前用于接收初始参数的 `{c} reply` 数组具有28个元素，因此也可以直接复用，只需要将用于记录已接收字节数的 `{c} n` 清零即可。根据考核程序规定，当前得分储存在应答帧下标为18的位置，直接通过 `{c} printf` 输出即可。

<!-- next-version -->

```c added=93,94,95,96,97,98,100
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

uint16_t jisuanCRC(uint8_t data[], int len)···（折叠）

int spin(float jiaodu)···（折叠）

int sample()···（折叠）

void submit(uint8_t xinbiao, uint16_t xinbiaolight)···（折叠）

void find(uint8_t xinbiao, float jiaodu, uint16_t goal)···（折叠）

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        find(1, roughangle1, goal);
        find(2, roughangle2, goal);
        find(3, roughangle3, goal);
    }

    requestnum++;
    frame1[3] = 0x03;
    frame1[4] = requestnum;
    crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    n = 0;

    while(n < 22)
    {
        int m = read(serialnum, reply + n, 22 - n);

        if(m <= 0)
            break;

        n += m;
    }

    //构建最终确认指令帧
    requestnum++;
    frame1[3] = 0x40;
    frame1[4] = requestnum;
    crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    close(serialnum);

    return 0;
}
```

向下位机发送最终确认指令。与上一阶段相同，最终确认指令也不具有载荷，因此继续复用 `{c} frame1` 数组，将指令类型改为`{c} 0x40`，请求序号加一，重新计算CRC后直接发送即可。最后调用 `{c} close` 函数关闭串口，结束程序。

<!-- next-version -->

```c added=56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,170,171,172,173,174,175,176,177,178,179,180,181,192,193,208,209,222,223,259,260,261,262,263,264,265,266,267,268,269,270,276,277,300,301,302,303,304,305,306,307,308,309,310
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>
#include <poll.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

//计算CRC校验码
uint16_t jisuanCRC(uint8_t data[], int len)
{
    uint16_t crc = 0xFFFF;

    for(int i = 0; i < len; i++)
    {
        crc ^= data[i] << 8;

        for(int j = 0; j < 8; j++)
        {
            if(crc & 0x8000)
            {
                crc = (crc << 1) ^ 0x1021;
            }
            else
            {
                crc <<= 1;
            }
        }
    }

    return crc;
}

//旋转至指定角度，通信成功返回1，失败返回0
int spin(float jiaodu)
{
    uint8_t spinframe[12];
    requestnum++;
    spinframe[0] = 0xA5;
    spinframe[1] = 0x5A;
    spinframe[2] = 0x03;
    spinframe[3] = 0x20;
    spinframe[4] = requestnum;
    spinframe[5] = 0x04;
    memcpy(&spinframe[6], &jiaodu, 4);
    uint16_t crc2 = jisuanCRC(&spinframe[2], 8);
    spinframe[10] = crc2 & 0xFF;
    spinframe[11] = crc2 >> 8;

    int bytenum = write(serialnum, spinframe, 12);

    if(bytenum != 12)
        return 0;

    uint8_t reply2[17];
    int n2 = 0;

    struct pollfd p = {serialnum, POLLIN, 0};
    int chongfa = 0;

    while(n2 < 17)
    {
        if(poll(&p, 1, 1000) == 0)
        {
            if(n2 != 0 || chongfa >= 3)
                return 0;

            printf("旋转应答超时，重新发送\n");
            write(serialnum, spinframe, 12);
            chongfa++;
            continue;
        }

        int m = read(serialnum, reply2 + n2, 17 - n2);

        if(m <= 0)
            return 0;

        n2 += m;
    }

    return 1;
}

//采样并更新全局变量，成功返回1，失败返回0
int sample()
{
    uint8_t sampleframe[8];
    requestnum++;
    sampleframe[0] = 0xA5;
    sampleframe[1] = 0x5A;
    sampleframe[2] = 0x03;
    sampleframe[3] = 0x02;
    sampleframe[4] = requestnum;
    sampleframe[5] = 0x00;
    uint16_t crc3 = jisuanCRC(&sampleframe[2], 4);
    sampleframe[6] = crc3 & 0xFF;
    sampleframe[7] = crc3 >> 8;

    int bytenum = write(serialnum, sampleframe, 8);

    if(bytenum != 8)
        return 0;

    uint8_t reply3[26];
    int n3 = 0;

    struct pollfd p = {serialnum, POLLIN, 0};
    int chongfa = 0;

    while(n3 < 26)
    {
        if(poll(&p, 1, 1000) == 0)
        {
            if(n3 != 0 || chongfa >= 3)
                return 0;

            write(serialnum, sampleframe, 8);
            printf("采样应答超时，重新发送\n");
            chongfa++;
            continue;
        }

        int m = read(serialnum, reply3 + n3, 26 - n3);

        if(m <= 0)
            return 0;

        n3 += m;
    }

    memcpy(&samplenum, &reply3[6], 2);
    memcpy(&actualangle, &reply3[8], 4);
    memcpy(&light1, &reply3[16], 2);
    memcpy(&light2, &reply3[18], 2);
    memcpy(&light3, &reply3[20], 2);
    spinstate = reply3[22];

    return 1;
}

//提交指定信标的底片
void submit(uint8_t xinbiao, uint16_t xinbiaolight)
{
    uint8_t submitframe[18];
    requestnum++;
    submitframe[0] = 0xA5;
    submitframe[1] = 0x5A;
    submitframe[2] = 0x03;
    submitframe[3] = 0x30;
    submitframe[4] = requestnum;
    submitframe[5] = 0x0A;
    submitframe[6] = 1;
    memcpy(&submitframe[7], &samplenum, 2);
    submitframe[9] = xinbiao;
    memcpy(&submitframe[10], &actualangle, 4);
    memcpy(&submitframe[14], &xinbiaolight, 2);
    uint16_t crc = jisuanCRC(&submitframe[2], 14);
    submitframe[16] = crc & 0xFF;
    submitframe[17] = crc >> 8;

    write(serialnum, submitframe, 18);

    uint8_t reply4[11];
    int n4 = 0;

    while(n4 < 11)
    {
        int m = read(serialnum, reply4 + n4, 11 - n4);

        if(m <= 0)
            break;

        n4 += m;
    }
}

//寻找指定信标，完成校准及底片提交
void find(uint8_t xinbiao, float jiaodu, uint16_t goal)
{
    uint16_t xinbiaolight;

    spin(jiaodu);
    sleep(4);

    if(sample() == 1)
    {
        if(xinbiao == 1)
            xinbiaolight = light1;
        else if(xinbiao == 2)
            xinbiaolight = light2;
        else
            xinbiaolight = light3;

        float delta = (1000 - xinbiaolight) / 20.0f;
        float option1 = actualangle - delta;
        float option2 = actualangle + delta;

        spin(option1);
        sleep(4);

        if(sample() == 1)
        {
            if(xinbiao == 1)
                xinbiaolight = light1;
            else if(xinbiao == 2)
                xinbiaolight = light2;
            else
                xinbiaolight = light3;

            if(xinbiaolight < goal || spinstate != 0)
            {
                spin(option2);
                sleep(2);

                if(sample() == 0)
                    return;

                if(xinbiao == 1)
                    xinbiaolight = light1;
                else if(xinbiao == 2)
                    xinbiaolight = light2;
                else
                    xinbiaolight = light3;
            }

            if(xinbiaolight >= goal && spinstate == 0)
            {
                submit(xinbiao, xinbiaolight);
            }
        }
    }
}

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    //构建初始参数请求帧
    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    int n = 0;

    while(n < 28)
    {
        int m = read(serialnum, reply + n, 28 - n);

        if(m <= 0)
            break;

        n += m;
    }

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    //解析初始参数
    if(n == 28)
    {
        memcpy(&roughangle1, &reply[8], 4);
        memcpy(&roughangle2, &reply[12], 4);
        memcpy(&roughangle3, &reply[16], 4);
        memcpy(&spinspeed, &reply[20], 4);
        memcpy(&goal, &reply[24], 2);

        //完成三个信标的校准及底片提交
        find(1, roughangle1, goal);
        find(2, roughangle2, goal);
        find(3, roughangle3, goal);
    }

    //构建得分查询指令帧
    requestnum++;
    frame1[3] = 0x03;
    frame1[4] = requestnum;
    crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    n = 0;

    while(n < 22)
    {
        int m = read(serialnum, reply + n, 22 - n);

        if(m <= 0)
            break;

        n += m;
    }

    //构建最终确认指令帧
    requestnum++;
    frame1[3] = 0x40;
    frame1[4] = requestnum;
    crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    close(serialnum);

    return 0;
}
```

<!-- next-version -->

```c
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <string.h>

int serialnum;
uint8_t requestnum = 1;
uint16_t samplenum;
float actualangle;
uint16_t light1, light2, light3;
uint8_t spinstate;

//计算CRC校验码
uint16_t jisuanCRC(uint8_t data[], int len)
{
    uint16_t crc = 0xFFFF;

    for(int i = 0; i < len; i++)
    {
        crc ^= data[i] << 8;

        for(int j = 0; j < 8; j++)
        {
            if(crc & 0x8000)
            {
                crc = (crc << 1) ^ 0x1021;
            }
            else
            {
                crc <<= 1;
            }
        }
    }

    return crc;
}

//旋转至指定角度
void spin(float jiaodu)
{
    uint8_t spinframe[12];
    requestnum++;
    spinframe[0] = 0xA5;
    spinframe[1] = 0x5A;
    spinframe[2] = 0x03;
    spinframe[3] = 0x20;
    spinframe[4] = requestnum;
    spinframe[5] = 0x04;
    memcpy(&spinframe[6], &jiaodu, 4);
    uint16_t crc2 = jisuanCRC(&spinframe[2], 8);
    spinframe[10] = crc2 & 0xFF;
    spinframe[11] = crc2 >> 8;

    write(serialnum, spinframe, 12);

    uint8_t reply2[17];
    read(serialnum, reply2, 17);
}

//采样并更新全局变量
void sample()
{
    uint8_t sampleframe[8];
    requestnum++;
    sampleframe[0] = 0xA5;
    sampleframe[1] = 0x5A;
    sampleframe[2] = 0x03;
    sampleframe[3] = 0x02;
    sampleframe[4] = requestnum;
    sampleframe[5] = 0x00;
    uint16_t crc3 = jisuanCRC(&sampleframe[2], 4);
    sampleframe[6] = crc3 & 0xFF;
    sampleframe[7] = crc3 >> 8;

    write(serialnum, sampleframe, 8);

    uint8_t reply3[26];
    read(serialnum, reply3, 26);

    memcpy(&samplenum, &reply3[6], 2);
    memcpy(&actualangle, &reply3[8], 4);
    memcpy(&light1, &reply3[16], 2);
    memcpy(&light2, &reply3[18], 2);
    memcpy(&light3, &reply3[20], 2);
    spinstate = reply3[22];
}

//提交指定信标的底片
void submit(uint8_t xinbiao, uint16_t xinbiaolight)
{
    uint8_t submitframe[18];
    requestnum++;
    submitframe[0] = 0xA5;
    submitframe[1] = 0x5A;
    submitframe[2] = 0x03;
    submitframe[3] = 0x30;
    submitframe[4] = requestnum;
    submitframe[5] = 0x0A;
    submitframe[6] = 1;
    memcpy(&submitframe[7], &samplenum, 2);
    submitframe[9] = xinbiao;
    memcpy(&submitframe[10], &actualangle, 4);
    memcpy(&submitframe[14], &xinbiaolight, 2);
    uint16_t crc = jisuanCRC(&submitframe[2], 14);
    submitframe[16] = crc & 0xFF;
    submitframe[17] = crc >> 8;

    write(serialnum, submitframe, 18);

    uint8_t reply4[11];
    read(serialnum, reply4, 11);
}

//寻找指定信标，完成校准及底片提交
void find(uint8_t xinbiao, float jiaodu, uint16_t goal)
{
    uint16_t xinbiaolight;

    spin(jiaodu);
    sleep(4);
    sample();

    if(xinbiao == 1)
        xinbiaolight = light1;
    else if(xinbiao == 2)
        xinbiaolight = light2;
    else
        xinbiaolight = light3;

    float delta = (1000 - xinbiaolight) / 20.0f;
    float option1 = actualangle - delta;
    float option2 = actualangle + delta;

    spin(option1);
    sleep(4);
    sample();

    if(xinbiao == 1)
        xinbiaolight = light1;
    else if(xinbiao == 2)
        xinbiaolight = light2;
    else
        xinbiaolight = light3;

    if(xinbiaolight < goal || spinstate != 0)
    {
        spin(option2);
        sleep(2);
        sample();

        if(xinbiao == 1)
            xinbiaolight = light1;
        else if(xinbiao == 2)
            xinbiaolight = light2;
        else
            xinbiaolight = light3;
    }

    if(xinbiaolight >= goal && spinstate == 0)
    {
        submit(xinbiao, xinbiaolight);
    }
}

int main(void)
{
    serialnum = open("/dev/pts/1", O_RDWR | O_NOCTTY);

    //获取初始参数
    uint8_t frame1[8];
    frame1[0] = 0xA5;
    frame1[1] = 0x5A;
    frame1[2] = 0x03;
    frame1[3] = 0x01;
    frame1[4] = requestnum;
    frame1[5] = 0x00;
    uint16_t crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    uint8_t reply[28];
    read(serialnum, reply, 28);

    float roughangle1, roughangle2, roughangle3, spinspeed;
    uint16_t goal;

    memcpy(&roughangle1, &reply[8], 4);
    memcpy(&roughangle2, &reply[12], 4);
    memcpy(&roughangle3, &reply[16], 4);
    memcpy(&spinspeed, &reply[20], 4);
    memcpy(&goal, &reply[24], 2);

    //完成三个信标的校准及底片提交
    find(1, roughangle1, goal);
    find(2, roughangle2, goal);
    find(3, roughangle3, goal);

    //查询得分
    requestnum++;
    frame1[3] = 0x03;
    frame1[4] = requestnum;
    crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);
    read(serialnum, reply, 22);

    //最终确认
    requestnum++;
    frame1[3] = 0x40;
    frame1[4] = requestnum;
    crc = jisuanCRC(&frame1[2], 4);
    frame1[6] = crc & 0xFF;
    frame1[7] = crc >> 8;

    write(serialnum, frame1, 8);

    close(serialnum);

    return 0;
}
```

该版本在最终版的基础上，去掉了所有判断、半帧和超时重传等防御性设计，只关注功能实现。
